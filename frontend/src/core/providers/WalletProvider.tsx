'use client';

// =============================================================================
// Wallet Provider - Multi-wallet support via Stellar Wallet Kit
// Uses CUSTOM modal for full styling control (not library's Shadow DOM modal)
// Supports: Freighter, xBull, Albedo, Lobstr, Hana, and more
// =============================================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  ReactNode,
  useRef,
  useState,
} from 'react';
import { getWalletKit, type ISupportedWallet } from '../config/wallet-kit';
import { env } from '../config/env';
import type { WalletState, WalletStatus } from '../contracts/types';
import { WalletModal } from '@/features/wallet';

// =============================================================================
// Extended State
// =============================================================================

interface ExtendedWalletState extends Omit<WalletState, 'freighterInstalled'> {
  selectedWallet: ISupportedWallet | null;
  availableWallets: ISupportedWallet[];
  walletKitReady: boolean;
}

// =============================================================================
// Actions
// =============================================================================

type WalletAction =
  | { type: 'KIT_READY'; wallets: ISupportedWallet[] }
  | { type: 'CONNECT_START' }
  | { type: 'CONNECT_SUCCESS'; address: string; network: 'testnet' | 'mainnet'; wallet: ISupportedWallet }
  | { type: 'CONNECT_ERROR'; error: string }
  | { type: 'DISCONNECT' }
  | { type: 'NETWORK_CHANGED'; network: 'testnet' | 'mainnet' }
  | { type: 'CLEAR_ERROR' };

// =============================================================================
// Reducer
// =============================================================================

const initialState: ExtendedWalletState = {
  status: 'disconnected',
  address: null,
  network: null,
  error: null,
  selectedWallet: null,
  availableWallets: [],
  walletKitReady: false,
};

function walletReducer(state: ExtendedWalletState, action: WalletAction): ExtendedWalletState {
  switch (action.type) {
    case 'KIT_READY':
      return {
        ...state,
        walletKitReady: true,
        availableWallets: action.wallets,
      };

    case 'CONNECT_START':
      return {
        ...state,
        status: 'connecting',
        error: null,
      };

    case 'CONNECT_SUCCESS':
      return {
        ...state,
        status: 'connected',
        address: action.address,
        network: action.network,
        selectedWallet: action.wallet,
        error: null,
      };

    case 'CONNECT_ERROR':
      return {
        ...state,
        status: 'error',
        error: action.error,
      };

    case 'DISCONNECT':
      return {
        ...initialState,
        walletKitReady: state.walletKitReady,
        availableWallets: state.availableWallets,
      };

    case 'NETWORK_CHANGED':
      return {
        ...state,
        network: action.network,
      };

    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
        status: state.address ? 'connected' : 'disconnected',
      };

    default:
      return state;
  }
}

// =============================================================================
// Context
// =============================================================================

interface WalletContextValue {
  state: WalletState & { selectedWallet: ISupportedWallet | null };
  connect: () => Promise<boolean>;
  disconnect: () => void;
  refreshWallet: () => Promise<void>;
  formatAddress: (address: string | null) => string;
  isCorrectNetwork: boolean;
  clearError: () => void;
  signTransaction: (xdr: string) => Promise<string>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface WalletProviderProps {
  children: ReactNode;
}

export function WalletProvider({ children }: WalletProviderProps) {
  const [state, dispatch] = useReducer(walletReducer, initialState);
  const kitRef = useRef<ReturnType<typeof getWalletKit> | null>(null);

  // Custom modal state - we control the UI, not the library
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  // Initialize wallet kit (client-only)
  useEffect(() => {
    const initKit = async () => {
      // Initialize kit only on client
      if (!kitRef.current) {
        kitRef.current = getWalletKit();
      }
      const kit = kitRef.current;

      // Get available wallets
      const wallets = await kit.getSupportedWallets();
      dispatch({ type: 'KIT_READY', wallets });
    };

    initKit();
  }, []);

  // Connect wallet - opens OUR custom modal (not library's Shadow DOM modal)
  const connect = useCallback(async (): Promise<boolean> => {
    // Just open the modal - actual connection happens in handleSelectWallet
    setIsModalOpen(true);
    return true;
  }, []);

  // Handle wallet selection from our custom modal
  const handleSelectWallet = useCallback(async (wallet: ISupportedWallet): Promise<void> => {
    setIsConnecting(true);
    dispatch({ type: 'CONNECT_START' });

    try {
      // Ensure kit is initialized
      if (!kitRef.current) {
        kitRef.current = getWalletKit();
      }
      const kit = kitRef.current;

      // Set the selected wallet in the kit
      kit.setWallet(wallet.id);

      // Get address from the wallet
      const { address } = await kit.getAddress();

      if (!address) {
        throw new Error('Could not get wallet address');
      }

      // Determine network (kit uses network from config)
      const network = env.STELLAR_NETWORK as 'testnet' | 'mainnet';

      dispatch({
        type: 'CONNECT_SUCCESS',
        address,
        network,
        wallet,
      });

      setIsModalOpen(false);
    } catch (error) {
      console.error('Wallet connection error:', error);
      dispatch({
        type: 'CONNECT_ERROR',
        error: error instanceof Error ? error.message : 'Failed to connect wallet',
      });
      throw error; // Re-throw so WalletModal can handle it
    } finally {
      setIsConnecting(false);
    }
  }, []);

  // Disconnect wallet
  const disconnect = useCallback(() => {
    dispatch({ type: 'DISCONNECT' });
  }, []);

  // Refresh wallet state
  const refreshWallet = useCallback(async () => {
    if (state.status !== 'connected' || !state.selectedWallet || !kitRef.current) return;

    try {
      const kit = kitRef.current;
      const { address } = await kit.getAddress();

      if (address && address !== state.address) {
        dispatch({
          type: 'CONNECT_SUCCESS',
          address,
          network: state.network || 'testnet',
          wallet: state.selectedWallet,
        });
      }
    } catch (error) {
      console.error('Refresh wallet failed:', error);
    }
  }, [state.status, state.address, state.network, state.selectedWallet]);

  // Sign transaction
  const signTransaction = useCallback(async (xdr: string): Promise<string> => {
    if (!state.address) {
      throw new Error('Wallet not connected');
    }

    if (!kitRef.current) {
      kitRef.current = getWalletKit();
    }
    const kit = kitRef.current;

    const networkPassphrase =
      env.STELLAR_NETWORK === 'mainnet'
        ? 'Public Global Stellar Network ; September 2015'
        : 'Test SDF Network ; September 2015';

    const { signedTxXdr } = await kit.signTransaction(xdr, {
      networkPassphrase,
      address: state.address,
    });

    return signedTxXdr;
  }, [state.address]);

  // Format address for display
  const formatAddress = useCallback((address: string | null): string => {
    if (!address) return '';
    if (address.length <= 10) return address;
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
  }, []);

  // Check if connected to correct network
  const isCorrectNetwork = state.network === env.STELLAR_NETWORK;

  // Create legacy-compatible state for existing components
  const legacyState: WalletState & { selectedWallet: ISupportedWallet | null } = {
    status: state.status as WalletStatus,
    address: state.address,
    network: state.network,
    freighterInstalled: state.walletKitReady, // Maps to kit ready
    error: state.error,
    selectedWallet: state.selectedWallet,
  };

  const value: WalletContextValue = {
    state: legacyState,
    connect,
    disconnect,
    refreshWallet,
    formatAddress,
    isCorrectNetwork,
    clearError,
    signTransaction,
  };

  return (
    <WalletContext.Provider value={value}>
      {children}

      {/* Custom Wallet Modal - we control the styling, not the library */}
      <WalletModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        wallets={state.availableWallets}
        onSelectWallet={handleSelectWallet}
        isConnecting={isConnecting}
      />
    </WalletContext.Provider>
  );
}

// =============================================================================
// Hook
// =============================================================================

export function useWallet(): WalletContextValue {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }

  return context;
}
