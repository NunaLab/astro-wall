'use client';

// =============================================================================
// Pixel Modal - Buy and Edit Pixels with Image Upload
// =============================================================================

import { useState, useCallback, useEffect } from 'react';
import { usePixels } from '@/core/providers/PixelProvider';
import { useWallet } from '@/core/providers/WalletProvider';
import { useTransactions } from '@/core/providers/TransactionProvider';
import { pixelService } from '@/core/services/pixel.service';
import { horizonService, AccountBalance } from '@/core/services/horizon.service';
import { imageProcessingService } from '@/core/services/image-processing.service';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { ColorPicker } from './ColorPicker';
import { RentalSection } from './RentalSection';
import { ImageUploadModal, type ImageUploadResult } from './ImageUploadModal';
import { cn } from '@/shared/utils/cn';
import { formatAddress, formatXLM, formatZone, colorToHex } from '@/shared/utils/format';
import { env } from '@/core/config/env';
import type { Pixel } from '@/core/contracts/types';

export function PixelModal() {
  const { state: pixelState, deselectPixel, updatePixel, syncPixelAfterTransaction, refreshSelectedPixel } = usePixels();
  const { state: walletState, connect, formatAddress: formatWalletAddress, isCorrectNetwork } = useWallet();
  const { startTransaction, updateStatus, completeTransaction } = useTransactions();

  const [selectedColor, setSelectedColor] = useState<number>(0xffffff);
  const [isProcessing, setIsProcessing] = useState(false);
  const [walletBalance, setWalletBalance] = useState<AccountBalance | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [showImageUpload, setShowImageUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  const { selectedPixel, selectedPixelData, selectedPixelPrice, loadingSelected, gridConfig } = pixelState;

  // Check if contract is paused
  const isContractPaused = gridConfig?.paused ?? false;

  // Fetch wallet balance when modal opens and wallet is connected
  useEffect(() => {
    if (!walletState.address || !selectedPixel) {
      setWalletBalance(null);
      return;
    }

    const fetchBalance = async () => {
      setLoadingBalance(true);
      const balance = await horizonService.getAccountBalance(walletState.address!);
      setWalletBalance(balance);
      setLoadingBalance(false);
    };

    fetchBalance();
  }, [walletState.address, selectedPixel]);

  const isOpen = selectedPixel !== null;
  const isOwner = selectedPixelData?.owner === walletState.address;
  const isAvailable = !selectedPixelData?.owner;
  const isConnected = walletState.status === 'connected';

  // Calculate if user has sufficient balance (with buffer for fees)
  const requiredXLM = selectedPixelPrice?.priceXLM ?? 0;
  const requiredWithBuffer = requiredXLM + 0.5; // Buffer for tx fees
  // Only allow transaction if balance is loaded AND sufficient (never assume true)
  const hasEnoughBalance = loadingBalance
    ? null // Unknown while loading
    : walletBalance
      ? parseFloat(walletBalance.xlmFormatted) >= requiredWithBuffer
      : false; // No balance loaded = can't proceed

  // Validate color is within valid RGB range
  const isValidColor = (color: number): boolean => {
    return Number.isInteger(color) && color >= 0x000000 && color <= 0xFFFFFF;
  };

  // Buy pixel handler
  const handleBuy = useCallback(async () => {
    if (!selectedPixel || !walletState.address) return;

    setIsProcessing(true);
    const txId = startTransaction(
      'buy_pixel',
      `Buying pixel (${selectedPixel.x}, ${selectedPixel.y})`,
      { x: selectedPixel.x, y: selectedPixel.y }
    );

    // Create optimistic pixel for instant UI feedback
    const optimisticPixel: Pixel = {
      x: selectedPixel.x,
      y: selectedPixel.y,
      color: 0xffffff,
      owner: walletState.address,
      lastModified: new Date(),
      isMerged: false,
      imageHash: null,
      linkUrl: null,
    };

    try {
      updateStatus(txId, 'signing');

      const result = await pixelService.buyPixel(
        walletState.address,
        selectedPixel.x,
        selectedPixel.y
      );

      completeTransaction(txId, result);

      if (result.success) {
        // Update local state IMMEDIATELY with optimistic pixel
        // This ensures UI shows ownership right away
        updatePixel(optimisticPixel);

        // Sync from blockchain in background (don't await to keep UI snappy)
        // This will update with actual blockchain data once confirmed
        syncPixelAfterTransaction(selectedPixel.x, selectedPixel.y)
          .then((syncedPixel) => {
            if (syncedPixel) {
              // Update with actual blockchain data
              updatePixel(syncedPixel);
            }
            // If sync fails, optimistic data remains (which is correct)
          })
          .catch(() => {
            // On sync error, keep optimistic data
          });
      }
    } catch (error) {
      // Handle user rejection vs actual errors
      const errorMessage = error instanceof Error ? error.message : 'Transaction failed';
      const isUserRejection = errorMessage.toLowerCase().includes('rejected') ||
                              errorMessage.toLowerCase().includes('cancelled') ||
                              errorMessage.toLowerCase().includes('denied');

      completeTransaction(txId, {
        success: false,
        error: isUserRejection ? 'Transaction cancelled by user' : errorMessage,
      });
    } finally {
      setIsProcessing(false);
    }
  }, [
    selectedPixel,
    walletState.address,
    startTransaction,
    updateStatus,
    completeTransaction,
    updatePixel,
    syncPixelAfterTransaction,
  ]);

  // Set color handler
  const handleSetColor = useCallback(async () => {
    if (!selectedPixel || !walletState.address || !selectedPixelData) return;

    // Validate color before proceeding
    if (!isValidColor(selectedColor)) {
      console.error(`[PixelModal] Invalid color value: ${selectedColor}`);
      return;
    }

    setIsProcessing(true);
    const txId = startTransaction(
      'set_color',
      `Changing color of (${selectedPixel.x}, ${selectedPixel.y})`,
      { x: selectedPixel.x, y: selectedPixel.y, color: selectedColor }
    );

    // Store original pixel for rollback
    const originalPixel = { ...selectedPixelData };

    // Create optimistic update for instant feedback
    const optimisticPixel: Pixel = {
      ...selectedPixelData,
      color: selectedColor,
      lastModified: new Date(),
    };

    // Rollback function if transaction fails
    const rollback = () => {
      console.log('[PixelModal] Rolling back optimistic update');
      updatePixel(originalPixel);
    };

    try {
      updateStatus(txId, 'signing');

      // Apply optimistic update BEFORE signing (instant feedback)
      updatePixel(optimisticPixel);

      const result = await pixelService.setColor(
        walletState.address,
        selectedPixel.x,
        selectedPixel.y,
        selectedColor
      );

      completeTransaction(txId, result);

      if (result.success) {
        // Sync from blockchain in background
        syncPixelAfterTransaction(selectedPixel.x, selectedPixel.y)
          .then((syncedPixel) => {
            if (syncedPixel) {
              updatePixel(syncedPixel);
            }
          })
          .catch((err) => {
            console.warn('[PixelModal] Sync failed after setColor:', err);
            // Keep optimistic data on sync error (transaction succeeded)
          });
      } else {
        // Transaction failed - rollback
        rollback();
      }
    } catch (error) {
      // Transaction threw - rollback
      rollback();

      const errorMessage = error instanceof Error ? error.message : 'Transaction failed';
      const isUserRejection = errorMessage.toLowerCase().includes('rejected') ||
                              errorMessage.toLowerCase().includes('cancelled') ||
                              errorMessage.toLowerCase().includes('denied');

      completeTransaction(txId, {
        success: false,
        error: isUserRejection ? 'Transaction cancelled by user' : errorMessage,
      });
    } finally {
      setIsProcessing(false);
    }
  }, [
    selectedPixel,
    walletState.address,
    selectedPixelData,
    selectedColor,
    startTransaction,
    updateStatus,
    completeTransaction,
    updatePixel,
    syncPixelAfterTransaction,
    isValidColor,
  ]);

  // Handle image upload complete
  const handleImageUploadComplete = useCallback(
    async (result: ImageUploadResult) => {
      if (!result.success || !result.imageHash || !result.pixels || !selectedPixel || !walletState.address) {
        return;
      }

      setShowImageUpload(false);
      setIsProcessing(true);

      const txId = startTransaction(
        'set_image',
        `Uploading image to pixel (${selectedPixel.x}, ${selectedPixel.y})`,
        { x: selectedPixel.x, y: selectedPixel.y, cid: result.ipfsCid }
      );

      try {
        updateStatus(txId, 'signing');

        // Calculate area from owned pixel (single pixel for now)
        const ownedArea = imageProcessingService.calculateOwnedArea([selectedPixel]);

        if (!ownedArea) {
          throw new Error('Could not calculate owned area');
        }

        // Upload and apply image
        const uploadResult = await pixelService.uploadAndApplyImage(
          walletState.address,
          ownedArea.minX,
          ownedArea.minY,
          ownedArea.width,
          ownedArea.height,
          result.imageHash,
          '', // linkUrl - can be extended later
          result.pixels,
          (step, progress) => {
            setUploadProgress(`${step} (${Math.round(progress)}%)`);
          }
        );

        completeTransaction(txId, uploadResult);

        if (uploadResult.success) {
          // Update local pixel IMMEDIATELY with new color
          if (result.pixels.length > 0 && selectedPixelData) {
            const optimisticPixel: Pixel = {
              ...selectedPixelData,
              color: result.pixels[0].color,
              imageHash: result.ipfsCid || null,
              lastModified: new Date(),
            };
            updatePixel(optimisticPixel);
          }

          // Sync from blockchain in background
          syncPixelAfterTransaction(selectedPixel.x, selectedPixel.y)
            .then((syncedPixel) => {
              if (syncedPixel) {
                updatePixel(syncedPixel);
              }
            })
            .catch(() => {
              // Keep optimistic data on error
            });
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Image upload failed';
        const isUserRejection = errorMessage.toLowerCase().includes('rejected') ||
                                errorMessage.toLowerCase().includes('cancelled') ||
                                errorMessage.toLowerCase().includes('denied');

        completeTransaction(txId, {
          success: false,
          error: isUserRejection ? 'Transaction cancelled by user' : errorMessage,
        });
      } finally {
        setIsProcessing(false);
        setUploadProgress(null);
      }
    },
    [
      selectedPixel,
      selectedPixelData,
      walletState.address,
      startTransaction,
      updateStatus,
      completeTransaction,
      updatePixel,
      syncPixelAfterTransaction,
    ]
  );

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={deselectPixel}>
      <div className="w-full max-w-md">
        {/* Header */}
        <Modal.Header className="mb-4 sm:mb-6">
          <Modal.Title className="text-lg sm:text-xl">
            Pixel ({selectedPixel.x}, {selectedPixel.y})
          </Modal.Title>
          {selectedPixelPrice && (
            <Modal.Description>
              {formatZone(selectedPixelPrice.zone)}
            </Modal.Description>
          )}
        </Modal.Header>

        {/* Loading State */}
        {loadingSelected ? (
          <div className="flex justify-center py-8">
            <Spinner size="lg" label="Loading pixel data..." />
          </div>
        ) : (
          <Modal.Body>
            {/* Pixel Preview - using hardcoded colors */}
            <div className="flex justify-center mb-4 sm:mb-6">
              <div
                className={cn(
                  'w-24 h-24 sm:w-32 sm:h-32', // Smaller on mobile
                  'border-2 border-[#262626]',   // Hardcoded border
                  'rounded-lg',
                  'shadow-lg'
                )}
                style={{
                  backgroundColor: selectedPixelData
                    ? colorToHex(selectedPixelData.color)
                    : '#1a1a2e',
                }}
              />
            </div>

            {/* Pixel Info - using hardcoded colors */}
            <dl className="space-y-2 sm:space-y-3 mb-4 sm:mb-6">
              <InfoRow
                label="Status"
                value={
                  isAvailable ? (
                    <span className="text-[#22C55E]">Available</span>
                  ) : isOwner ? (
                    <span className="text-[#5865F2]">Owned by you</span>
                  ) : (
                    <span className="text-[#A8A8A8]">Owned</span>
                  )
                }
              />

              {selectedPixelData?.owner && (
                <InfoRow
                  label="Owner"
                  value={
                    <span className="font-mono text-sm">
                      {formatAddress(selectedPixelData.owner)}
                    </span>
                  }
                />
              )}

              {selectedPixelPrice && (
                <InfoRow
                  label="Price"
                  value={
                    <span className="font-semibold">
                      {formatXLM(selectedPixelPrice.priceXLM)}
                    </span>
                  }
                />
              )}

              {/* Wallet Balance - only show when connected and pixel is available */}
              {isConnected && isAvailable && walletBalance && (
                <InfoRow
                  label="Your Balance"
                  value={
                    <span className={cn(
                      "font-mono text-sm",
                      !hasEnoughBalance && "text-[#EF4444]"  // Hardcoded error color
                    )}>
                      {walletBalance.xlmFormatted} XLM
                    </span>
                  }
                />
              )}

              {selectedPixelData?.color !== undefined && (
                <InfoRow
                  label="Current Color"
                  value={
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded border border-[#262626]"
                        style={{ backgroundColor: colorToHex(selectedPixelData.color) }}
                      />
                      <span className="font-mono text-xs uppercase text-[#FAFAFA]">
                        {colorToHex(selectedPixelData.color)}
                      </span>
                    </div>
                  }
                />
              )}
            </dl>

            {/* Network Warning - using hardcoded colors */}
            {isConnected && !isCorrectNetwork && (
              <div className="mb-4 p-3 rounded-lg bg-[#EAB308]/10 border border-[#EAB308]/30">
                <p className="text-sm text-[#EAB308] font-medium">
                  Wrong Network
                </p>
                <p className="text-xs text-[#A8A8A8] mt-1">
                  Please switch to {env.STELLAR_NETWORK} in your Freighter wallet to interact with this pixel.
                </p>
              </div>
            )}

            {/* Insufficient Balance Warning - using hardcoded colors */}
            {isConnected && isAvailable && walletBalance && hasEnoughBalance === false && (
              <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
                <p className="text-sm text-[#EF4444] font-medium">
                  Insufficient Balance
                </p>
                <p className="text-xs text-[#A8A8A8] mt-1">
                  You need at least {requiredWithBuffer.toFixed(2)} XLM to buy this pixel (including fees).
                  Current balance: {walletBalance.xlmFormatted} XLM
                </p>
              </div>
            )}

            {/* Actions - using hardcoded colors */}
            {!isConnected ? (
              <div className="text-center space-y-4">
                <p className="text-sm text-[#888888]">
                  Connect your wallet to interact with this pixel
                </p>
                <Button onClick={connect} variant="primary" fullWidth>
                  Connect Wallet
                </Button>
              </div>
            ) : isAvailable ? (
              <Button
                onClick={handleBuy}
                variant="primary"
                fullWidth
                disabled={isProcessing || !isCorrectNetwork || hasEnoughBalance !== true || loadingBalance || isContractPaused}
                isLoading={isProcessing || loadingBalance}
                title={
                  isContractPaused
                    ? 'Contract is paused - transactions temporarily disabled'
                    : !isCorrectNetwork
                      ? `Switch to ${env.STELLAR_NETWORK} to buy`
                      : hasEnoughBalance === false
                        ? 'Insufficient balance'
                        : hasEnoughBalance === null
                          ? 'Checking balance...'
                          : undefined
                }
              >
                {isContractPaused
                  ? 'Contract Paused'
                  : loadingBalance
                    ? 'Checking balance...'
                    : isProcessing
                      ? 'Processing...'
                      : `Buy for ${selectedPixelPrice ? formatXLM(selectedPixelPrice.priceXLM) : '---'}`}
              </Button>
            ) : isOwner ? (
              <div className="space-y-4">
                {/* Color Picker Section */}
                <ColorPicker value={selectedColor} onChange={setSelectedColor} />

                <Button
                  onClick={handleSetColor}
                  variant="primary"
                  fullWidth
                  disabled={isProcessing || selectedColor === selectedPixelData?.color || !isCorrectNetwork || isContractPaused}
                  isLoading={isProcessing && !uploadProgress}
                  title={
                    isContractPaused
                      ? 'Contract is paused - transactions temporarily disabled'
                      : !isCorrectNetwork
                        ? `Switch to ${env.STELLAR_NETWORK} to update`
                        : undefined
                  }
                >
                  {isContractPaused ? 'Contract Paused' : isProcessing && !uploadProgress ? 'Processing...' : 'Update Color'}
                </Button>

                {/* Divider - using hardcoded colors */}
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#262626]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-2 bg-[#141414] text-[#888888]">
                      or
                    </span>
                  </div>
                </div>

                {/* Image Upload Button */}
                <Button
                  onClick={() => setShowImageUpload(true)}
                  variant="secondary"
                  fullWidth
                  disabled={isProcessing || !isCorrectNetwork || isContractPaused}
                  isLoading={isProcessing && !!uploadProgress}
                  title={
                    isContractPaused
                      ? 'Contract is paused - transactions temporarily disabled'
                      : !isCorrectNetwork
                        ? `Switch to ${env.STELLAR_NETWORK}`
                        : undefined
                  }
                  leftIcon={
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  }
                >
                  {uploadProgress || 'Upload Image'}
                </Button>

                <p className="text-center text-xs text-[#888888]">
                  Update fee: 0.1 XLM (burned)
                </p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-sm text-[#888888]">
                  This pixel belongs to another user
                </p>
                <p className="mt-2 text-xs text-[#888888]">
                  Owner: {formatWalletAddress(selectedPixelData?.owner || null)}
                </p>
              </div>
            )}

            {/* Rental Section - Only show if pixel has owner */}
            {selectedPixelData?.owner && (
              <RentalSection
                x={selectedPixel.x}
                y={selectedPixel.y}
                isOwner={isOwner}
                isConnected={isConnected}
                walletAddress={walletState.address}
                onRefresh={refreshSelectedPixel}
              />
            )}
          </Modal.Body>
        )}
      </div>

      {/* Image Upload Modal */}
      {selectedPixel && (
        <ImageUploadModal
          isOpen={showImageUpload}
          onClose={() => setShowImageUpload(false)}
          ownedPixels={[selectedPixel]}
          onUploadComplete={handleImageUploadComplete}
        />
      )}
    </Modal>
  );
}

// Info row subcomponent - using hardcoded colors
function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center">
      <dt className="text-sm text-[#888888]">{label}</dt>
      <dd className="text-sm text-[#FAFAFA]">{value}</dd>
    </div>
  );
}
