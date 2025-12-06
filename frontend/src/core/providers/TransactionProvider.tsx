'use client';

// =============================================================================
// Transaction Provider - Global transaction state management
// =============================================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import type { Transaction, TransactionType, TransactionStatus } from '../contracts/types';
import type { TransactionResult } from '../services/soroban.service';
import { TOAST_DURATION_MS } from '../config/constants';
import { useWallet } from './WalletProvider';

// =============================================================================
// State
// =============================================================================

interface TransactionState {
  transactions: Transaction[];
  activeTransaction: Transaction | null;
  isProcessing: boolean;
}

// =============================================================================
// Actions
// =============================================================================

type TransactionAction =
  | { type: 'START_TRANSACTION'; transaction: Transaction }
  | { type: 'UPDATE_TRANSACTION'; id: string; updates: Partial<Transaction> }
  | { type: 'COMPLETE_TRANSACTION'; id: string; result: TransactionResult }
  | { type: 'DISMISS_ACTIVE' }
  | { type: 'REMOVE_TRANSACTION'; id: string }
  | { type: 'CLEAR_COMPLETED' }
  | { type: 'CLEAR_ALL' };

// =============================================================================
// Reducer
// =============================================================================

const initialState: TransactionState = {
  transactions: [],
  activeTransaction: null,
  isProcessing: false,
};

function transactionReducer(
  state: TransactionState,
  action: TransactionAction
): TransactionState {
  switch (action.type) {
    case 'START_TRANSACTION':
      return {
        ...state,
        transactions: [action.transaction, ...state.transactions],
        activeTransaction: action.transaction,
        isProcessing: true,
      };

    case 'UPDATE_TRANSACTION': {
      const updatedTransactions = state.transactions.map((tx) =>
        tx.id === action.id ? { ...tx, ...action.updates } : tx
      );

      const updatedActive =
        state.activeTransaction?.id === action.id
          ? { ...state.activeTransaction, ...action.updates }
          : state.activeTransaction;

      return {
        ...state,
        transactions: updatedTransactions,
        activeTransaction: updatedActive,
      };
    }

    case 'COMPLETE_TRANSACTION': {
      const completedTx = state.transactions.find((tx) => tx.id === action.id);
      if (!completedTx) return state;

      const updates: Partial<Transaction> = {
        status: action.result.success ? 'success' : 'error',
        txHash: action.result.txHash,
        error: action.result.error,
        completedAt: new Date(),
      };

      const updatedTransactions = state.transactions.map((tx) =>
        tx.id === action.id ? { ...tx, ...updates } : tx
      );

      const updatedActive =
        state.activeTransaction?.id === action.id
          ? { ...state.activeTransaction, ...updates }
          : state.activeTransaction;

      return {
        ...state,
        transactions: updatedTransactions,
        activeTransaction: updatedActive,
        isProcessing: false,
      };
    }

    case 'DISMISS_ACTIVE':
      return {
        ...state,
        activeTransaction: null,
      };

    case 'REMOVE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.filter((tx) => tx.id !== action.id),
        activeTransaction:
          state.activeTransaction?.id === action.id ? null : state.activeTransaction,
      };

    case 'CLEAR_COMPLETED':
      return {
        ...state,
        transactions: state.transactions.filter(
          (tx) => tx.status !== 'success' && tx.status !== 'error'
        ),
      };

    case 'CLEAR_ALL':
      return initialState;

    default:
      return state;
  }
}

// =============================================================================
// Context
// =============================================================================

interface TransactionContextValue {
  state: TransactionState;
  startTransaction: (type: TransactionType, description: string, data?: Record<string, unknown>) => string;
  updateStatus: (id: string, status: TransactionStatus) => void;
  completeTransaction: (id: string, result: TransactionResult) => void;
  dismissActive: () => void;
  removeTransaction: (id: string) => void;
  clearCompleted: () => void;
  clearAll: () => void;
}

const TransactionContext = createContext<TransactionContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface TransactionProviderProps {
  children: ReactNode;
}

export function TransactionProvider({ children }: TransactionProviderProps) {
  const [state, dispatch] = useReducer(transactionReducer, initialState);
  const { state: walletState } = useWallet();
  const prevWalletAddressRef = useRef<string | null>(null);

  // Watch for wallet disconnects mid-transaction
  useEffect(() => {
    const wasConnected = prevWalletAddressRef.current !== null;
    const isNowDisconnected = walletState.address === null;
    const hasInProgressTransaction = state.transactions.some(
      (tx) => tx.status === 'pending' || tx.status === 'signing' || tx.status === 'confirming'
    );

    // If wallet was connected, is now disconnected, and we have in-progress transactions
    if (wasConnected && isNowDisconnected && hasInProgressTransaction) {
      console.warn('[TransactionProvider] Wallet disconnected mid-transaction, failing pending transactions');

      // Fail all in-progress transactions
      state.transactions
        .filter((tx) => tx.status === 'pending' || tx.status === 'signing' || tx.status === 'confirming')
        .forEach((tx) => {
          dispatch({
            type: 'COMPLETE_TRANSACTION',
            id: tx.id,
            result: {
              success: false,
              error: 'Wallet disconnected. Please reconnect and try again.',
            },
          });
        });
    }

    // Update the ref with current address
    prevWalletAddressRef.current = walletState.address;
  }, [walletState.address, state.transactions]);

  // Generate unique transaction ID using crypto.randomUUID for collision resistance
  const generateId = useCallback((): string => {
    // Use crypto.randomUUID if available (all modern browsers), fallback to composite ID
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return `tx_${crypto.randomUUID()}`;
    }
    // Fallback: combine timestamp + high-res time + random for uniqueness
    const timestamp = Date.now();
    const highRes = typeof performance !== 'undefined' ? performance.now() : 0;
    const random = Math.random().toString(36).slice(2, 11);
    return `tx_${timestamp}_${Math.floor(highRes * 1000)}_${random}`;
  }, []);

  // Start a new transaction
  const startTransaction = useCallback(
    (
      type: TransactionType,
      description: string,
      data?: Record<string, unknown>
    ): string => {
      const id = generateId();

      const transaction: Transaction = {
        id,
        type,
        status: 'pending',
        description,
        createdAt: new Date(),
        data,
      };

      dispatch({ type: 'START_TRANSACTION', transaction });
      return id;
    },
    [generateId]
  );

  // Update transaction status
  const updateStatus = useCallback((id: string, status: TransactionStatus) => {
    dispatch({
      type: 'UPDATE_TRANSACTION',
      id,
      updates: { status },
    });
  }, []);

  // Complete a transaction
  const completeTransaction = useCallback((id: string, result: TransactionResult) => {
    dispatch({ type: 'COMPLETE_TRANSACTION', id, result });

    // Auto-dismiss on success after delay
    if (result.success) {
      setTimeout(() => {
        dispatch({ type: 'DISMISS_ACTIVE' });
      }, TOAST_DURATION_MS);
    }
  }, []);

  // Dismiss active transaction toast
  const dismissActive = useCallback(() => {
    dispatch({ type: 'DISMISS_ACTIVE' });
  }, []);

  // Remove a specific transaction
  const removeTransaction = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_TRANSACTION', id });
  }, []);

  // Clear all completed transactions
  const clearCompleted = useCallback(() => {
    dispatch({ type: 'CLEAR_COMPLETED' });
  }, []);

  // Clear all transactions
  const clearAll = useCallback(() => {
    dispatch({ type: 'CLEAR_ALL' });
  }, []);

  const value: TransactionContextValue = {
    state,
    startTransaction,
    updateStatus,
    completeTransaction,
    dismissActive,
    removeTransaction,
    clearCompleted,
    clearAll,
  };

  return (
    <TransactionContext.Provider value={value}>{children}</TransactionContext.Provider>
  );
}

// =============================================================================
// Hook
// =============================================================================

export function useTransactions(): TransactionContextValue {
  const context = useContext(TransactionContext);

  if (!context) {
    throw new Error('useTransactions must be used within a TransactionProvider');
  }

  return context;
}
