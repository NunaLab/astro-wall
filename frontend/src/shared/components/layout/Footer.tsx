'use client';

// =============================================================================
// Footer Component - Minimalist
// =============================================================================

import { cn } from '@/shared/utils/cn';
import { env } from '@/core/config/env';
import { usePixels } from '@/core/providers/PixelProvider';

export function Footer() {
  const { state: pixelState } = usePixels();

  const gridInfo = pixelState.gridConfig
    ? `${pixelState.gridConfig.width}x${pixelState.gridConfig.height}`
    : '---';

  return (
    <footer
      className={cn(
        'h-[var(--footer-height)]',
        'border-t border-[var(--color-border)]',
        'bg-[var(--color-background)]',
        'px-4 sm:px-6',
        'flex items-center justify-between',
        'text-xs text-[var(--color-text-muted)]'
      )}
    >
      {/* Left - Grid Info */}
      <div className="flex items-center gap-4">
        <span>Grid: {gridInfo}</span>
        <span className="hidden sm:inline">|</span>
        <span className="hidden sm:inline">100% Decentralized</span>
      </div>

      {/* Right - Links */}
      <div className="flex items-center gap-4">
        <a
          href="https://stellar.org"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[var(--color-text-primary)] transition-colors"
        >
          Stellar
        </a>
        <span>|</span>
        <a
          href="https://soroban.stellar.org"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[var(--color-text-primary)] transition-colors"
        >
          Soroban
        </a>
        {env.STELLAR_NETWORK === 'testnet' && (
          <>
            <span>|</span>
            <a
              href="https://laboratory.stellar.org/#account-creator?network=test"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--color-text-primary)] transition-colors"
            >
              Friendbot
            </a>
          </>
        )}
      </div>
    </footer>
  );
}
