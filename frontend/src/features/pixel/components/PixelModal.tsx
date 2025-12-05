'use client';

// =============================================================================
// Pixel Modal - Buy and Edit Pixels
// =============================================================================

import { useState, useCallback } from 'react';
import { usePixels } from '@/core/providers/PixelProvider';
import { useWallet } from '@/core/providers/WalletProvider';
import { useTransactions } from '@/core/providers/TransactionProvider';
import { pixelService } from '@/core/services/pixel.service';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { ColorPicker } from './ColorPicker';
import { cn } from '@/shared/utils/cn';
import { formatAddress, formatXLM, formatZone, colorToHex } from '@/shared/utils/format';
import type { Pixel } from '@/core/contracts/types';

export function PixelModal() {
  const { state: pixelState, deselectPixel, updatePixel, refreshSelectedPixel } = usePixels();
  const { state: walletState, connect, formatAddress: formatWalletAddress } = useWallet();
  const { startTransaction, updateStatus, completeTransaction } = useTransactions();

  const [selectedColor, setSelectedColor] = useState<number>(0xffffff);
  const [isProcessing, setIsProcessing] = useState(false);

  const { selectedPixel, selectedPixelData, selectedPixelPrice, loadingSelected } = pixelState;

  const isOpen = selectedPixel !== null;
  const isOwner = selectedPixelData?.owner === walletState.address;
  const isAvailable = !selectedPixelData?.owner;
  const isConnected = walletState.status === 'connected';

  // Buy pixel handler
  const handleBuy = useCallback(async () => {
    if (!selectedPixel || !walletState.address) return;

    setIsProcessing(true);
    const txId = startTransaction(
      'buy_pixel',
      `Buying pixel (${selectedPixel.x}, ${selectedPixel.y})`,
      { x: selectedPixel.x, y: selectedPixel.y }
    );

    try {
      updateStatus(txId, 'signing');

      const result = await pixelService.buyPixel(
        walletState.address,
        selectedPixel.x,
        selectedPixel.y
      );

      completeTransaction(txId, result);

      if (result.success) {
        // Update local state with new pixel
        const newPixel: Pixel = {
          x: selectedPixel.x,
          y: selectedPixel.y,
          color: 0xffffff,
          owner: walletState.address,
          lastModified: new Date(),
          isMerged: false,
          imageHash: null,
          linkUrl: null,
        };
        updatePixel(newPixel);

        // Refresh from contract
        setTimeout(() => {
          refreshSelectedPixel();
        }, 1000);
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Transaction failed',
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
    refreshSelectedPixel,
  ]);

  // Set color handler
  const handleSetColor = useCallback(async () => {
    if (!selectedPixel || !walletState.address || !selectedPixelData) return;

    setIsProcessing(true);
    const txId = startTransaction(
      'set_color',
      `Changing color of (${selectedPixel.x}, ${selectedPixel.y})`,
      { x: selectedPixel.x, y: selectedPixel.y, color: selectedColor }
    );

    try {
      updateStatus(txId, 'signing');

      const result = await pixelService.setColor(
        walletState.address,
        selectedPixel.x,
        selectedPixel.y,
        selectedColor
      );

      completeTransaction(txId, result);

      if (result.success) {
        // Update local state
        updatePixel({
          ...selectedPixelData,
          color: selectedColor,
          lastModified: new Date(),
        });
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Transaction failed',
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
  ]);

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={deselectPixel}>
      <div className="w-full max-w-md">
        {/* Header */}
        <Modal.Header>
          <Modal.Title>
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
            {/* Pixel Preview */}
            <div className="flex justify-center mb-6">
              <div
                className={cn(
                  'w-32 h-32',
                  'border-2 border-[var(--color-border)]',
                  'rounded-[var(--radius-md)]',
                  'shadow-[var(--shadow-md)]'
                )}
                style={{
                  backgroundColor: selectedPixelData
                    ? colorToHex(selectedPixelData.color)
                    : '#1a1a2e',
                }}
              />
            </div>

            {/* Pixel Info */}
            <dl className="space-y-3 mb-6">
              <InfoRow
                label="Status"
                value={
                  isAvailable ? (
                    <span className="text-[var(--color-success)]">Available</span>
                  ) : isOwner ? (
                    <span className="text-[var(--color-accent)]">Owned by you</span>
                  ) : (
                    <span className="text-[var(--color-text-secondary)]">Owned</span>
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

              {selectedPixelData?.color !== undefined && (
                <InfoRow
                  label="Current Color"
                  value={
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded border border-[var(--color-border)]"
                        style={{ backgroundColor: colorToHex(selectedPixelData.color) }}
                      />
                      <span className="font-mono text-xs uppercase">
                        {colorToHex(selectedPixelData.color)}
                      </span>
                    </div>
                  }
                />
              )}
            </dl>

            {/* Actions */}
            {!isConnected ? (
              <div className="text-center space-y-4">
                <p className="text-sm text-[var(--color-text-muted)]">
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
                disabled={isProcessing}
                isLoading={isProcessing}
              >
                {isProcessing
                  ? 'Processing...'
                  : `Buy for ${selectedPixelPrice ? formatXLM(selectedPixelPrice.priceXLM) : '---'}`}
              </Button>
            ) : isOwner ? (
              <div className="space-y-4">
                <ColorPicker value={selectedColor} onChange={setSelectedColor} />

                <Button
                  onClick={handleSetColor}
                  variant="primary"
                  fullWidth
                  disabled={isProcessing || selectedColor === selectedPixelData?.color}
                  isLoading={isProcessing}
                >
                  {isProcessing ? 'Processing...' : 'Update Color'}
                </Button>

                <p className="text-center text-xs text-[var(--color-text-muted)]">
                  Update fee: 0.1 XLM (burned)
                </p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-sm text-[var(--color-text-muted)]">
                  This pixel belongs to another user
                </p>
                <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                  Owner: {formatWalletAddress(selectedPixelData?.owner || null)}
                </p>
              </div>
            )}
          </Modal.Body>
        )}
      </div>
    </Modal>
  );
}

// Info row subcomponent
function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center">
      <dt className="text-sm text-[var(--color-text-muted)]">{label}</dt>
      <dd className="text-sm text-[var(--color-text-primary)]">{value}</dd>
    </div>
  );
}
