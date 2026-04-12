'use client';

// =============================================================================
// Area Purchase Modal - Buy Multiple Pixels with Image Upload
// =============================================================================

import { useState, useCallback, useEffect } from 'react';
import { usePixels } from '@/core/providers/PixelProvider';
import { useWallet } from '@/core/providers/WalletProvider';
import { useTransactions } from '@/core/providers/TransactionProvider';
import { pixelService, PixelServiceClass } from '@/core/services/pixel.service';
import { horizonService, AccountBalance } from '@/core/services/horizon.service';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { ImageUploadModal, type ImageUploadResult } from './ImageUploadModal';
import { cn } from '@/shared/utils/cn';
import { formatXLM, formatZone } from '@/shared/utils/format';
import { env } from '@/core/config/env';
import type { NormalizedArea } from '@/core/contracts/types';

export function AreaPurchaseModal() {
  const {
    state: pixelState,
    deselectArea,
    normalizeArea,
    updatePixel,
    setSelectionMode,
  } = usePixels();
  const { state: walletState, connect, isCorrectNetwork } = useWallet();
  const { startTransaction, updateStatus, completeTransaction } = useTransactions();

  const [isProcessing, setIsProcessing] = useState(false);
  const [walletBalance, setWalletBalance] = useState<AccountBalance | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [showImageUpload, setShowImageUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [purchaseComplete, setPurchaseComplete] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ completed: number; total: number } | null>(null);

  const { selectedArea, areaPrice, loadingAreaPrice, selectionMode } = pixelState;

  // Modal should be open when we have a selected area in area mode
  const isOpen = selectedArea !== null && selectionMode === 'area';

  // Normalize area bounds
  const normalizedArea: NormalizedArea | null = selectedArea
    ? normalizeArea(selectedArea)
    : null;

  const isConnected = walletState.status === 'connected';

  // Fetch wallet balance when modal opens
  useEffect(() => {
    if (!walletState.address || !isOpen) {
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
  }, [walletState.address, isOpen]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setPurchaseComplete(false);
      setUploadProgress(null);
      setBatchProgress(null);
    }
  }, [isOpen]);

  // Calculate if user has sufficient balance
  const requiredXLM = areaPrice?.totalPriceXLM ?? 0;
  const requiredWithBuffer = requiredXLM + 1; // Buffer for tx fees
  const hasEnoughBalance = walletBalance
    ? parseFloat(walletBalance.xlmFormatted) >= requiredWithBuffer
    : true;

  // Close modal handler
  const handleClose = useCallback(() => {
    if (!isProcessing) {
      deselectArea();
    }
  }, [deselectArea, isProcessing]);

  // Check if area needs batching
  const needsBatching = normalizedArea
    ? normalizedArea.pixelCount > PixelServiceClass.MAX_PIXELS_PER_TX
    : false;

  const estimatedBatches = normalizedArea
    ? Math.ceil(normalizedArea.pixelCount / PixelServiceClass.MAX_PIXELS_PER_TX)
    : 0;

  // Buy area handler
  const handleBuyArea = useCallback(async () => {
    if (!selectedArea || !walletState.address || !normalizedArea) return;

    setIsProcessing(true);
    setBatchProgress(null);

    const txId = startTransaction(
      'buy_area',
      `Buying ${normalizedArea.pixelCount} pixels (${normalizedArea.width}x${normalizedArea.height})`,
      {
        startX: normalizedArea.minX,
        startY: normalizedArea.minY,
        endX: normalizedArea.maxX,
        endY: normalizedArea.maxY,
      }
    );

    try {
      updateStatus(txId, 'signing');

      // Use batched buying to avoid Soroban budget limits
      const result = await pixelService.buyAreaBatched(
        walletState.address,
        normalizedArea.minX,
        normalizedArea.minY,
        normalizedArea.maxX,
        normalizedArea.maxY,
        (completed, total) => {
          setBatchProgress({ completed, total });
        }
      );

      completeTransaction(txId, {
        success: result.success,
        txHash: result.txHashes[result.txHashes.length - 1], // Last tx hash
        error: result.error,
      });

      if (result.success) {
        setPurchaseComplete(true);
        // Update local pixel cache for all purchased pixels
        for (let x = normalizedArea.minX; x <= normalizedArea.maxX; x++) {
          for (let y = normalizedArea.minY; y <= normalizedArea.maxY; y++) {
            updatePixel({
              x,
              y,
              color: 0xffffff,
              owner: walletState.address,
              lastModified: new Date(),
              isMerged: false,
              imageHash: null,
              linkUrl: null,
            });
          }
        }
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Transaction failed',
      });
    } finally {
      setIsProcessing(false);
      setBatchProgress(null);
    }
  }, [
    selectedArea,
    normalizedArea,
    walletState.address,
    startTransaction,
    updateStatus,
    completeTransaction,
    updatePixel,
  ]);

  // Handle image upload for the area
  const handleImageUploadComplete = useCallback(
    async (result: ImageUploadResult) => {
      if (!result.success || !result.imageHash || !result.pixels || !normalizedArea || !walletState.address) {
        return;
      }

      setShowImageUpload(false);
      setIsProcessing(true);

      const txId = startTransaction(
        'set_area_image',
        `Applying image to ${normalizedArea.width}x${normalizedArea.height} area`,
        {
          startX: normalizedArea.minX,
          startY: normalizedArea.minY,
          width: normalizedArea.width,
          height: normalizedArea.height,
          cid: result.ipfsCid,
        }
      );

      try {
        updateStatus(txId, 'signing');

        // Upload and apply image to the area
        const uploadResult = await pixelService.uploadAndApplyImage(
          walletState.address,
          normalizedArea.minX,
          normalizedArea.minY,
          normalizedArea.width,
          normalizedArea.height,
          result.imageHash,
          '',
          result.pixels,
          (step, progress) => {
            setUploadProgress(`${step} (${Math.round(progress)}%)`);
          }
        );

        completeTransaction(txId, uploadResult);

        if (uploadResult.success) {
          // Update local cache with new colors
          for (const pixel of result.pixels) {
            updatePixel({
              x: normalizedArea.minX + pixel.x,
              y: normalizedArea.minY + pixel.y,
              color: pixel.color,
              owner: walletState.address,
              lastModified: new Date(),
              isMerged: true,
              imageHash: result.ipfsCid || null,
              linkUrl: null,
            });
          }

          // Close modal and switch back to single mode
          deselectArea();
          setSelectionMode('single');
        }
      } catch (error) {
        completeTransaction(txId, {
          success: false,
          error: error instanceof Error ? error.message : 'Image upload failed',
        });
      } finally {
        setIsProcessing(false);
        setUploadProgress(null);
      }
    },
    [
      normalizedArea,
      walletState.address,
      startTransaction,
      updateStatus,
      completeTransaction,
      updatePixel,
      deselectArea,
      setSelectionMode,
    ]
  );

  // Generate owned pixels array for ImageUploadModal
  const ownedPixelsForUpload = normalizedArea
    ? Array.from({ length: normalizedArea.width * normalizedArea.height }, (_, i) => ({
        x: normalizedArea.minX + (i % normalizedArea.width),
        y: normalizedArea.minY + Math.floor(i / normalizedArea.width),
      }))
    : [];

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={handleClose}>
      <div className="w-full max-w-md">
        {/* Header */}
        <Modal.Header className="mb-4 sm:mb-6">
          <Modal.Title className="text-lg sm:text-xl flex items-center gap-2">
            <svg className="w-5 h-5 text-[#5865F2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
            </svg>
            Area Selection
          </Modal.Title>
          {normalizedArea && (
            <Modal.Description>
              {normalizedArea.width} × {normalizedArea.height} pixels
            </Modal.Description>
          )}
        </Modal.Header>

        {/* Loading State */}
        {loadingAreaPrice ? (
          <div className="flex justify-center py-8">
            <Spinner size="lg" label="Calculating price..." />
          </div>
        ) : (
          <Modal.Body>
            {/* Area Preview */}
            {normalizedArea && (
              <div className="mb-4 p-4 bg-[#1a1a2e] rounded-lg border border-[#262626]">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-[#888888]">Position</span>
                    <p className="text-[#FAFAFA] font-mono">
                      ({normalizedArea.minX}, {normalizedArea.minY})
                    </p>
                  </div>
                  <div>
                    <span className="text-[#888888]">Size</span>
                    <p className="text-[#FAFAFA] font-mono">
                      {normalizedArea.width} × {normalizedArea.height}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#888888]">Total Pixels</span>
                    <p className="text-[#FAFAFA] font-semibold">
                      {normalizedArea.pixelCount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#888888]">Available</span>
                    <p className="text-[#22C55E] font-semibold">
                      {areaPrice?.availableCount.toLocaleString() ?? 0}
                    </p>
                  </div>
                </div>

                {/* Already owned warning */}
                {areaPrice && areaPrice.ownedCount > 0 && (
                  <div className="mt-3 p-2 rounded bg-[#EAB308]/10 border border-[#EAB308]/30">
                    <p className="text-xs text-[#EAB308]">
                      {areaPrice.ownedCount} pixel{areaPrice.ownedCount > 1 ? 's' : ''} already owned by others
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Price Breakdown */}
            {areaPrice && areaPrice.priceBreakdown.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm text-[#888888] mb-2">Price Breakdown</h4>
                <div className="space-y-2">
                  {areaPrice.priceBreakdown.map(({ zone, count, priceXLM }) => (
                    <div
                      key={zone}
                      className="flex justify-between items-center text-sm p-2 rounded bg-[#0a0a0a]"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded text-xs font-medium',
                            zone === 'premium' && 'bg-[#FFD700]/20 text-[#FFD700]',
                            zone === 'standard' && 'bg-[#C0C0C0]/20 text-[#C0C0C0]',
                            zone === 'exterior' && 'bg-[#CD7F32]/20 text-[#CD7F32]'
                          )}
                        >
                          {formatZone(zone)}
                        </span>
                        <span className="text-[#888888]">× {count}</span>
                      </span>
                      <span className="text-[#FAFAFA] font-mono">
                        {formatXLM(priceXLM)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="mt-3 pt-3 border-t border-[#262626] flex justify-between items-center">
                  <span className="text-[#FAFAFA] font-medium">Total</span>
                  <span className="text-xl font-bold text-[#22C55E]">
                    {formatXLM(areaPrice.totalPriceXLM)}
                  </span>
                </div>
              </div>
            )}

            {/* Wallet Balance */}
            {isConnected && walletBalance && (
              <div className="mb-4 flex justify-between items-center text-sm">
                <span className="text-[#888888]">Your Balance</span>
                <span
                  className={cn(
                    'font-mono',
                    !hasEnoughBalance ? 'text-[#EF4444]' : 'text-[#FAFAFA]'
                  )}
                >
                  {walletBalance.xlmFormatted} XLM
                </span>
              </div>
            )}

            {/* Network Warning */}
            {isConnected && !isCorrectNetwork && (
              <div className="mb-4 p-3 rounded-lg bg-[#EAB308]/10 border border-[#EAB308]/30">
                <p className="text-sm text-[#EAB308] font-medium">Wrong Network</p>
                <p className="text-xs text-[#A8A8A8] mt-1">
                  Please switch to {env.STELLAR_NETWORK} in your Freighter wallet.
                </p>
              </div>
            )}

            {/* Insufficient Balance Warning */}
            {isConnected && walletBalance && !hasEnoughBalance && (
              <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
                <p className="text-sm text-[#EF4444] font-medium">Insufficient Balance</p>
                <p className="text-xs text-[#A8A8A8] mt-1">
                  You need at least {requiredWithBuffer.toFixed(2)} XLM (including fees).
                </p>
              </div>
            )}

            {/* Actions */}
            {!isConnected ? (
              <div className="text-center space-y-4">
                <p className="text-sm text-[#888888]">
                  Connect your wallet to purchase this area
                </p>
                <Button onClick={connect} variant="primary" fullWidth>
                  Connect Wallet
                </Button>
              </div>
            ) : purchaseComplete ? (
              <div className="space-y-4">
                {/* Success message */}
                <div className="p-4 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 text-center">
                  <svg className="w-8 h-8 mx-auto mb-2 text-[#22C55E]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-[#22C55E] font-medium">Purchase Complete!</p>
                  <p className="text-xs text-[#A8A8A8] mt-1">
                    You now own {normalizedArea?.pixelCount} pixels
                  </p>
                </div>

                {/* Upload image option */}
                <Button
                  onClick={() => setShowImageUpload(true)}
                  variant="primary"
                  fullWidth
                  disabled={isProcessing}
                  isLoading={isProcessing && !!uploadProgress}
                  leftIcon={
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  }
                >
                  {uploadProgress || 'Upload Image to Area'}
                </Button>

                <Button onClick={handleClose} variant="secondary" fullWidth>
                  Done
                </Button>
              </div>
            ) : areaPrice?.availableCount === 0 ? (
              <div className="text-center">
                <p className="text-sm text-[#EF4444]">
                  All pixels in this area are already owned
                </p>
                <Button onClick={handleClose} variant="secondary" fullWidth className="mt-4">
                  Select Different Area
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Batch warning for large areas */}
                {needsBatching && !isProcessing && (
                  <div className="p-3 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/30">
                    <p className="text-sm text-[#3B82F6] font-medium">Large Area Purchase</p>
                    <p className="text-xs text-[#A8A8A8] mt-1">
                      This purchase requires {estimatedBatches} transactions due to blockchain limits.
                      You&apos;ll need to sign each transaction in Freighter.
                    </p>
                  </div>
                )}

                {/* Batch progress */}
                {batchProgress && (
                  <div className="p-3 rounded-lg bg-[#0a0a0a] border border-[#262626]">
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-[#888888]">Progress</span>
                      <span className="text-[#FAFAFA]">
                        {batchProgress.completed} / {batchProgress.total} pixels
                      </span>
                    </div>
                    <div className="w-full bg-[#262626] rounded-full h-2">
                      <div
                        className="bg-[#22C55E] h-2 rounded-full transition-all duration-300"
                        style={{ width: `${(batchProgress.completed / batchProgress.total) * 100}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#888888] mt-2 text-center">
                      Please sign each transaction in Freighter...
                    </p>
                  </div>
                )}

                <Button
                  onClick={handleBuyArea}
                  variant="primary"
                  fullWidth
                  disabled={isProcessing || !isCorrectNetwork || !hasEnoughBalance || loadingBalance}
                  isLoading={isProcessing || loadingBalance}
                >
                  {loadingBalance
                    ? 'Checking balance...'
                    : isProcessing
                      ? batchProgress
                        ? `Buying... (${Math.round((batchProgress.completed / batchProgress.total) * 100)}%)`
                        : 'Processing...'
                      : `Buy ${areaPrice?.availableCount ?? 0} Pixels for ${formatXLM(areaPrice?.totalPriceXLM ?? 0)}`}
                </Button>

                <Button onClick={handleClose} variant="ghost" fullWidth disabled={isProcessing}>
                  Cancel
                </Button>

                <p className="text-center text-xs text-[#888888]">
                  Transaction fee: ~{needsBatching ? `${(estimatedBatches * 0.1).toFixed(1)}` : '0.1'} XLM
                </p>
              </div>
            )}
          </Modal.Body>
        )}
      </div>

      {/* Image Upload Modal */}
      {normalizedArea && purchaseComplete && (
        <ImageUploadModal
          isOpen={showImageUpload}
          onClose={() => setShowImageUpload(false)}
          ownedPixels={ownedPixelsForUpload}
          onUploadComplete={handleImageUploadComplete}
        />
      )}
    </Modal>
  );
}
