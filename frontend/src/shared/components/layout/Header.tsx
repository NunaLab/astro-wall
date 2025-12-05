'use client';

// =============================================================================
// Header Component - Minimalist Museum Style
// =============================================================================

import { useWallet } from '@/core/providers/WalletProvider';
import { usePixels } from '@/core/providers/PixelProvider';
import { Button } from '../ui/Button';
import { env } from '@/core/config/env';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

export function Header() {
  const { state: walletState, connect, disconnect, formatAddress, isCorrectNetwork } = useWallet();
  const { state: pixelState } = usePixels();

  const totalPixels = pixelState.gridConfig
    ? pixelState.gridConfig.width * pixelState.gridConfig.height
    : 0;

  return (
    <header
      className={cn(
        'h-[var(--header-height)]',
        'border-b border-[var(--color-border)]',
        'bg-[var(--color-background)]'
      )}
    >
      <div className="h-full max-w-[var(--max-width-content)] mx-auto px-4 sm:px-6 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-8 h-8',
              'bg-[var(--color-accent)]',
              'rounded-[var(--radius-md)]',
              'flex items-center justify-center'
            )}
          >
            <span className="text-[var(--color-text-inverse)] font-bold text-sm">A</span>
          </div>
          <div className="hidden sm:block">
            <h1 className="text-base font-semibold text-[var(--color-text-primary)] leading-tight">
              Astro Wall
            </h1>
            <p className="text-xs text-[var(--color-text-muted)] leading-tight">
              Decentralized Canvas
            </p>
          </div>
        </div>

        {/* Center Stats - Hidden on mobile */}
        <div className="hidden md:flex items-center gap-8">
          <Stat
            label="Total Pixels"
            value={totalPixels > 0 ? formatNumber(totalPixels) : '---'}
          />
          <Stat
            label="Base Price"
            value={
              pixelState.gridConfig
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
                    ? 'text-[var(--color-success)]'
                    : 'text-[var(--color-warning)]'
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
              {/* Network Warning */}
              {!isCorrectNetwork && (
                <span className="hidden sm:inline text-xs text-[var(--color-error)]">
                  Wrong network
                </span>
              )}

              {/* Wallet Info */}
              <div className="hidden sm:block text-right">
                <p className="text-sm font-mono text-[var(--color-text-primary)]">
                  {formatAddress(walletState.address)}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {walletState.network === 'mainnet' ? 'Mainnet' : 'Testnet'}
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
              disabled={
                walletState.status === 'connecting' ||
                walletState.freighterInstalled === false
              }
              isLoading={walletState.status === 'connecting'}
            >
              {walletState.freighterInstalled === false
                ? 'Install Freighter'
                : 'Connect Wallet'}
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

// Stat subcomponent
function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="text-center">
      <p className="text-sm font-medium text-[var(--color-text-primary)]">{value}</p>
      <p className="text-xs text-[var(--color-text-muted)]">{label}</p>
    </div>
  );
}
