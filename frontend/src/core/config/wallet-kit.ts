// =============================================================================
// Stellar Wallet Kit Configuration
// Supports multiple wallets: Freighter, xBull, Albedo, Lobstr, WalletConnect
// Client-only - must be initialized after hydration
// =============================================================================

import {
  StellarWalletsKit,
  WalletNetwork,
  FreighterModule,
  xBullModule,
  AlbedoModule,
  LobstrModule,
  HanaModule,
  FREIGHTER_ID,
} from '@creit.tech/stellar-wallets-kit';
import type { IModalTheme } from '@creit.tech/stellar-wallets-kit';
import { env } from './env';

// Singleton instance - lazily initialized on client only
let walletKitInstance: StellarWalletsKit | null = null;

// Dark theme for the wallet modal - ensures visibility on dark backgrounds
const DARK_MODAL_THEME: IModalTheme = {
  bgColor: '#1a1a2e',              // Dark background matching app
  textColor: '#e0e0e0',            // Light gray text - clearly visible
  solidTextColor: '#ffffff',       // White for headings/important text
  headerButtonColor: '#888888',    // Gray close button
  dividerColor: 'rgba(255, 255, 255, 0.2)', // Subtle divider
  helpBgColor: '#141424',          // Slightly darker help section
  notAvailableTextColor: '#888888', // Muted gray for unavailable
  notAvailableBgColor: '#252540',   // Darker badge background
  notAvailableBorderColor: '#3a3a5e', // Subtle border
};

export function getWalletKit(): StellarWalletsKit {
  // Only create on client side
  if (typeof window === 'undefined') {
    throw new Error('WalletKit can only be used on the client side');
  }

  if (!walletKitInstance) {
    // Determine network from environment
    const network =
      env.STELLAR_NETWORK === 'mainnet' ? WalletNetwork.PUBLIC : WalletNetwork.TESTNET;

    // Create modules only on client
    const modules = [
      new FreighterModule(),
      new xBullModule(),
      new AlbedoModule(),
      new LobstrModule(),
      new HanaModule(),
    ];

    walletKitInstance = new StellarWalletsKit({
      network,
      selectedWalletId: FREIGHTER_ID,
      modules,
      modalTheme: DARK_MODAL_THEME, // Apply dark theme to modal
    });
  }
  return walletKitInstance;
}

// Export wallet IDs for convenience
export {
  FREIGHTER_ID,
  WalletNetwork,
} from '@creit.tech/stellar-wallets-kit';

export { type ISupportedWallet } from '@creit.tech/stellar-wallets-kit';
