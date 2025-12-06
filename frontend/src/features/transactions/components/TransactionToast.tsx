'use client';

// =============================================================================
// Transaction Toast - Shows active transaction status
// =============================================================================

import { useTransactions } from '@/core/providers/TransactionProvider';
import { Toast } from '@/shared/components/ui/Toast';
import { getExplorerTxUrl } from '@/core/config/networks';
import { env } from '@/core/config/env';

export function TransactionToast() {
  const { state, dismissActive } = useTransactions();
  const { activeTransaction } = state;

  if (!activeTransaction) return null;

  // Determine toast type based on status
  const getToastType = () => {
    switch (activeTransaction.status) {
      case 'pending':
      case 'signing':
      case 'submitting':
      case 'confirming':
        return 'loading';
      case 'success':
        return 'success';
      case 'error':
        return 'error';
      default:
        return 'info';
    }
  };

  // Get status message
  const getMessage = () => {
    switch (activeTransaction.status) {
      case 'pending':
        return 'Preparing transaction...';
      case 'signing':
        return 'Please sign in your wallet (check Freighter)...';
      case 'submitting':
        return 'Submitting to Stellar network...';
      case 'confirming':
        return 'Waiting for blockchain confirmation (~5s)...';
      case 'success':
        return 'Transaction confirmed on blockchain!';
      case 'error':
        // Provide user-friendly error messages (case-insensitive matching)
        const error = activeTransaction.error || 'Transaction failed';
        const errorLower = error.toLowerCase();
        if (errorLower.includes('cancelled') || errorLower.includes('canceled') || errorLower.includes('rejected') || errorLower.includes('denied')) {
          return 'You cancelled the transaction';
        }
        if (errorLower.includes('insufficient') || errorLower.includes('balance')) {
          return 'Insufficient XLM balance for this transaction';
        }
        if (errorLower.includes('timeout')) {
          return 'Transaction timed out - please try again';
        }
        if (errorLower.includes('network') || errorLower.includes('connection')) {
          return 'Network error - please check your connection';
        }
        return error;
      default:
        return '';
    }
  };

  // Get action for success
  const getAction = () => {
    if (activeTransaction.status === 'success' && activeTransaction.txHash) {
      return {
        label: 'View on Explorer',
        onClick: () => {
          window.open(
            getExplorerTxUrl(env.STELLAR_NETWORK, activeTransaction.txHash!),
            '_blank'
          );
        },
      };
    }
    return undefined;
  };

  // Only allow dismiss on success/error
  const canDismiss =
    activeTransaction.status === 'success' || activeTransaction.status === 'error';

  return (
    <Toast
      type={getToastType()}
      title={activeTransaction.description}
      message={getMessage()}
      isVisible={true}
      onClose={canDismiss ? dismissActive : undefined}
      action={getAction()}
    />
  );
}
