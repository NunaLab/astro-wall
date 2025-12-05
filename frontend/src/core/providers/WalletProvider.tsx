'use client';

// =============================================================================
// Wallet Provider - Global wallet state management
// =============================================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  ReactNode,
} from 'react';
import {
  isConnected,
  isAllowed,
  requestAccess,
  getAddress,
  getNetwork,
} from '@stellar/freighter-api';
import { env } from '../config/env';
import type { WalletState, WalletStatus } from '../contracts/types';

// =============================================================================
// Actions
// =============================================================================

type WalletAction =
  | { type: 'CHECK_FREIGHTER_START' }
  | { type: 'FREIGHTER_NOT_INSTALLED' }
  | { type: 'FREIGHTER_INSTALLED' }
  | { type: 'CONNECT_START' }
  | { type: 'CONNECT_SUCCESS'; address: string; network: 'testnet' | 'mainnet' }
  | { type: 'CONNECT_ERROR'; error: string }
  | { type: 'DISCONNECT' }
  | { type: 'NETWORK_CHANGED'; network: 'testnet' | 'mainnet' }
  | { type: 'CLEAR_ERROR' };

// =============================================================================
// Reducer
// =============================================================================

const initialState: WalletState = {
  status: 'disconnected',
  address: null,
  network: null,
  freighterInstalled: null,
  error: null,
};

function walletReducer(state: WalletState, action: WalletAction): WalletState {
  switch (action.type) {
    case 'CHECK_FREIGHTER_START':
      return { ...state, freighterInstalled: null };

    case 'FREIGHTER_NOT_INSTALLED':
      return {
        ...state,
        freighterInstalled: false,
        status: 'disconnected',
      };

    case 'FREIGHTER_INSTALLED':
      return { ...state, freighterInstalled: true };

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
        freighterInstalled: state.freighterInstalled,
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
  state: WalletState;
  connect: () => Promise<boolean>;
  disconnect: () => void;
  refreshWallet: () => Promise<void>;
  formatAddress: (address: string | null) => string;
  isCorrectNetwork: boolean;
  clearError: () => void;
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

  // Check if Freighter is installed and auto-connect if allowed
  useEffect(() => {
    const checkFreighter = async () => {
      dispatch({ type: 'CHECK_FREIGHTER_START' });

      try {
        const connectedResult = await isConnected();

        if (!connectedResult.isConnected) {
          dispatch({ type: 'FREIGHTER_NOT_INSTALLED' });
          return;
        }

        dispatch({ type: 'FREIGHTER_INSTALLED' });

        // Check if already allowed (auto-reconnect)
        const allowedResult = await isAllowed();

        if (allowedResult.isAllowed) {
          // Get current address and network
          const addressResult = await getAddress();
          const networkResult = await getNetwork();

          if (addressResult.address) {
            const network = networkResult.network === 'PUBLIC' ? 'mainnet' : 'testnet';
            dispatch({
              type: 'CONNECT_SUCCESS',
              address: addressResult.address,
              network,
            });
          }
        }
      } catch (error) {
        console.error('Freighter check failed:', error);
        dispatch({ type: 'FREIGHTER_NOT_INSTALLED' });
      }
    };

    checkFreighter();
  }, []);

  // Connect wallet
  const connect = useCallback(async (): Promise<boolean> => {
    dispatch({ type: 'CONNECT_START' });

    try {
      // Check Freighter installation
      const connectedResult = await isConnected();

      if (!connectedResult.isConnected) {
        dispatch({ type: 'CONNECT_ERROR', error: 'Freighter wallet is not installed' });
        return false;
      }

      // Request access
      const accessResult = await requestAccess();

      if (accessResult.error) {
        dispatch({ type: 'CONNECT_ERROR', error: accessResult.error });
        return false;
      }

      // Get address
      const addressResult = await getAddress();

      if (!addressResult.address) {
        dispatch({ type: 'CONNECT_ERROR', error: 'Could not get wallet address' });
        return false;
      }

      // Get network
      const networkResult = await getNetwork();
      const network = networkResult.network === 'PUBLIC' ? 'mainnet' : 'testnet';

      dispatch({
        type: 'CONNECT_SUCCESS',
        address: addressResult.address,
        network,
      });

      return true;
    } catch (error) {
      console.error('Connect error:', error);
      dispatch({
        type: 'CONNECT_ERROR',
        error: error instanceof Error ? error.message : 'Failed to connect wallet',
      });
      return false;
    }
  }, []);

  // Disconnect wallet (local only - Freighter doesn't have logout)
  const disconnect = useCallback(() => {
    dispatch({ type: 'DISCONNECT' });
  }, []);

  // Refresh wallet state
  const refreshWallet = useCallback(async () => {
    if (state.status !== 'connected') return;

    try {
      const addressResult = await getAddress();
      const networkResult = await getNetwork();

      if (addressResult.address) {
        const network = networkResult.network === 'PUBLIC' ? 'mainnet' : 'testnet';

        if (addressResult.address !== state.address || network !== state.network) {
          dispatch({
            type: 'CONNECT_SUCCESS',
            address: addressResult.address,
            network,
          });
        }
      }
    } catch (error) {
      console.error('Refresh wallet failed:', error);
    }
  }, [state.status, state.address, state.network]);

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

  const value: WalletContextValue = {
    state,
    connect,
    disconnect,
    refreshWallet,
    formatAddress,
    isCorrectNetwork,
    clearError,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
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
