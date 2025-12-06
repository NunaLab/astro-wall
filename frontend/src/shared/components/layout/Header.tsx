'use client';

// =============================================================================
// Header Component - Minimalist Museum Style with Multi-Wallet Support
// =============================================================================

import { useMemo, useState, useCallback } from 'react';
import { useWallet } from '@/core/providers/WalletProvider';
import { usePixels } from '@/core/providers/PixelProvider';
import { Button } from '../ui/Button';
import { env } from '@/core/config/env';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

// Known user pixels from transaction history (to sync existing purchases)
// These are the pixels purchased before the sync system was implemented
const KNOWN_USER_PIXELS = [
  { x: 98, y: 98 },
  { x: 113, y: 103 },
  { x: 88, y: 108 },
  { x: 148, y: 20 },
  { x: 81, y: 31 },
  { x: 98, y: 32 },
  { x: 114, y: 91 },
  { x: 93, y: 37 },
  { x: 134, y: 41 },
];

export function Header() {
  const { state: walletState, connect, disconnect, formatAddress, isCorrectNetwork } = useWallet();
  const { state: pixelState, syncUserPixels, updatePixel } = usePixels();
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncedCount, setSyncedCount] = useState<number | null>(null);

  // Get wallet name for display
  const walletName = walletState.selectedWallet?.name || 'Wallet';

  // Sync known pixels from blockchain using server-side API
  const handleSyncPixels = useCallback(async () => {
    if (isSyncing) return;

    setIsSyncing(true);
    setSyncedCount(null);

    try {
      // Call the server-side blockchain API (uses Node.js runtime)
      const response = await fetch('/api/blockchain/pixels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coordinates: KNOWN_USER_PIXELS }),
      });

      const data = await response.json();

      if (data.success && data.pixels) {
        // Update local state with synced pixels
        for (const pixel of data.pixels) {
          updatePixel({
            ...pixel,
            lastModified: new Date(pixel.lastModified),
          });
        }
        setSyncedCount(data.found);
      } else {
        console.error('[Header] Sync failed:', data.error);
        setSyncedCount(0);
      }

      // Clear count after 3 seconds
      setTimeout(() => setSyncedCount(null), 3000);
    } catch (error) {
      console.error('[Header] Sync failed:', error);
      setSyncedCount(0);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, updatePixel]);

  const totalPixels = pixelState.gridConfig
    ? pixelState.gridConfig.width * pixelState.gridConfig.height
    : 0;

  // Count owned pixels from cache (pixels owned by connected wallet)
  const ownedPixelsCount = useMemo(() => {
    if (!walletState.address || walletState.status !== 'connected') return 0;

    let count = 0;
    pixelState.pixels.forEach((pixel) => {
      if (pixel.owner === walletState.address) {
        count++;
      }
    });
    return count;
  }, [walletState.address, walletState.status, pixelState.pixels]);

  // Using HARDCODED colors to guarantee visibility (CSS variables may not load properly)
  return (
    <header
      className={cn(
        'h-16',                        // Fixed height instead of CSS var
        'border-b border-[#262626]',   // Hardcoded border color
        'bg-[#0A0A0A]'                 // Hardcoded background color
      )}
    >
      <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-8 h-8',
              'bg-[#5865F2]',           // Hardcoded accent color
              'rounded-lg',
              'flex items-center justify-center'
            )}
          >
            <span className="text-[#0A0A0A] font-bold text-sm">A</span>
          </div>
          <div className="hidden sm:block">
            <h1 className="text-base font-semibold text-[#FAFAFA] leading-tight">
              Astro Wall
            </h1>
            <p className="text-xs text-[#888888] leading-tight">
              Decentralized Canvas
            </p>
          </div>
        </div>

        {/* Center Stats - Hidden on mobile */}
        <div className="hidden md:flex items-center gap-8">
          <Stat
            label="Total Pixels"
            value={
              pixelState.loadingConfig
                ? <span className="text-[#666]">Loading...</span>
                : totalPixels > 0
                  ? formatNumber(totalPixels)
                  : '---'
            }
          />
          <Stat
            label="Base Price"
            value={
              pixelState.loadingConfig
                ? <span className="text-[#666]">Loading...</span>
                : pixelState.gridConfig
                  ? `${pixelState.gridConfig.basePriceXLM} XLM`
                  : '---'
            }
          />
          <Stat
            label="Network"
            value={
              <span
                className={cn(
                  env.STELLAR_NETWORK === 'mainnet'
                    ? 'text-[#22C55E]'        // Hardcoded success (green)
                    : 'text-[#EAB308]'        // Hardcoded warning (yellow)
                )}
              >
                {env.STELLAR_NETWORK === 'mainnet' ? 'Mainnet' : 'Testnet'}
              </span>
            }
          />
        </div>

        {/* Wallet Connection */}
        <div className="flex items-center gap-3">
          {walletState.status === 'connected' ? (
            <>
              {/* Owned Pixels Badge + Sync Button */}
              <div className="hidden sm:flex items-center gap-2">
                <div
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1',
                    'bg-[#5865F2]/10 rounded-lg',
                    'border border-[#5865F2]/30'
                  )}
                >
                  <span className="text-xs text-[#5865F2]">
                    {ownedPixelsCount} pixel{ownedPixelsCount !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* Sync Button - syncs known pixels from blockchain */}
                <button
                  onClick={handleSyncPixels}
                  disabled={isSyncing}
                  className={cn(
                    'px-2 py-1 rounded-md text-xs',
                    'bg-[#1a1a1a] hover:bg-[#262626]',
                    'border border-[#333]',
                    'text-[#888] hover:text-[#FAFAFA]',
                    'transition-colors duration-200',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                  title="Sync your pixels from blockchain"
                >
                  {isSyncing ? (
                    <span className="flex items-center gap-1">
                      <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Syncing...
                    </span>
                  ) : syncedCount !== null ? (
                    <span className="text-[#22C55E]">Synced {syncedCount}!</span>
                  ) : (
                    'Sync'
                  )}
                </button>
              </div>

              {/* Network Warning */}
              {!isCorrectNetwork && (
                <span className="hidden sm:inline text-xs text-[#EF4444]">
                  Wrong network
                </span>
              )}

              {/* Wallet Info */}
              <div className="hidden sm:block text-right">
                <p className="text-sm font-mono text-[#FAFAFA]">
                  {formatAddress(walletState.address)}
                </p>
                <p className="text-xs text-[#888888]">
                  {walletName} • {walletState.network === 'mainnet' ? 'Mainnet' : 'Testnet'}
                </p>
              </div>

              {/* Disconnect Button */}
              <Button variant="secondary" size="sm" onClick={disconnect}>
                Disconnect
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={connect}
              disabled={walletState.status === 'connecting'}
              isLoading={walletState.status === 'connecting'}
            >
              Connect Wallet
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

// Stat subcomponent - using hardcoded colors
function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="text-center">
      <p className="text-sm font-medium text-[#FAFAFA]">{value}</p>
      <p className="text-xs text-[#888888]">{label}</p>
    </div>
  );
}
