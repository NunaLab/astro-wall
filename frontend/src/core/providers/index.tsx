'use client';

// =============================================================================
// Combined App Providers
// =============================================================================

import React, { ReactNode } from 'react';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { WalletProvider } from './WalletProvider';
import { PixelProvider } from './PixelProvider';
import { TransactionProvider } from './TransactionProvider';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <WalletProvider>
        <TransactionProvider>
          <PixelProvider>{children}</PixelProvider>
        </TransactionProvider>
      </WalletProvider>
    </ErrorBoundary>
  );
}

// Re-export individual providers and hooks
export { WalletProvider, useWallet } from './WalletProvider';
export { PixelProvider, usePixels } from './PixelProvider';
export { TransactionProvider, useTransactions } from './TransactionProvider';
