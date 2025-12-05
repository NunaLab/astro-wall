'use client';

// =============================================================================
// Combined App Providers
// =============================================================================

import React, { ReactNode } from 'react';
import { WalletProvider } from './WalletProvider';
import { PixelProvider } from './PixelProvider';
import { TransactionProvider } from './TransactionProvider';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <WalletProvider>
      <TransactionProvider>
        <PixelProvider>{children}</PixelProvider>
      </TransactionProvider>
    </WalletProvider>
  );
}

// Re-export individual providers and hooks
export { WalletProvider, useWallet } from './WalletProvider';
export { PixelProvider, usePixels } from './PixelProvider';
export { TransactionProvider, useTransactions } from './TransactionProvider';
