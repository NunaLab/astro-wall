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
        return 'Please sign in your wallet...';
      case 'submitting':
        return 'Submitting to network...';
      case 'confirming':
        return 'Waiting for confirmation...';
      case 'success':
        return 'Transaction confirmed!';
      case 'error':
        return activeTransaction.error || 'Transaction failed';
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
