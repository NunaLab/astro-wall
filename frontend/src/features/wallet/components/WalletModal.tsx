'use client';

// =============================================================================
// WalletModal - Custom wallet selection modal (replaces library's built-in UI)
// Location: src/features/wallet/components/WalletModal.tsx
// =============================================================================

import { useState, useCallback } from 'react';
import { Modal } from '@/shared/components/ui/Modal';
import { Spinner } from '@/shared/components/ui/Spinner';
import type { ISupportedWallet } from '@creit.tech/stellar-wallets-kit';

// =============================================================================
// Types
// =============================================================================

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallets: ISupportedWallet[];
  onSelectWallet: (wallet: ISupportedWallet) => Promise<void>;
  isConnecting: boolean;
}

// =============================================================================
// Component
// =============================================================================

export function WalletModal({
  isOpen,
  onClose,
  wallets,
  onSelectWallet,
  isConnecting,
}: WalletModalProps) {
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Reset state and close modal
  const handleClose = useCallback(() => {
    setSelectedWalletId(null);
    setConnectionError(null);
    onClose();
  }, [onClose]);

  const handleSelectWallet = useCallback(
    async (wallet: ISupportedWallet) => {
      if (!wallet.isAvailable) {
        // Open wallet's website in new tab
        window.open(wallet.url, '_blank', 'noopener,noreferrer');
        return;
      }

      setSelectedWalletId(wallet.id);
      setConnectionError(null);
      try {
        await onSelectWallet(wallet);
        handleClose();
      } catch (error) {
        console.error('Failed to connect wallet:', error);
        const errorMessage = error instanceof Error
          ? error.message
          : 'Failed to connect. Please try again.';
        setConnectionError(errorMessage);
        setSelectedWalletId(null);
      }
    },
    [onSelectWallet, handleClose]
  );

  // Separate available and unavailable wallets
  const availableWallets = wallets.filter((w) => w.isAvailable);
  const unavailableWallets = wallets.filter((w) => !w.isAvailable);

  return (
    <Modal isOpen={isOpen} onClose={handleClose}>
      <Modal.Header>
        <Modal.Title>Connect Wallet</Modal.Title>
        <Modal.Description>
          Select a wallet to connect to Astro Wall
        </Modal.Description>
      </Modal.Header>

      <Modal.Body>
        {/* Connection Error */}
        {connectionError && (
          <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
            <p className="text-sm text-[#EF4444] font-medium">Connection Failed</p>
            <p className="text-xs text-[#A8A8A8] mt-1">{connectionError}</p>
          </div>
        )}

        {/* Available Wallets - using hardcoded colors */}
        {availableWallets.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-[#888888] uppercase tracking-wide">
              Available
            </p>
            <div className="space-y-2">
              {availableWallets.map((wallet) => (
                <WalletButton
                  key={wallet.id}
                  wallet={wallet}
                  isSelected={selectedWalletId === wallet.id}
                  isConnecting={isConnecting && selectedWalletId === wallet.id}
                  onClick={() => handleSelectWallet(wallet)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Unavailable Wallets - using hardcoded colors */}
        {unavailableWallets.length > 0 && (
          <div className="space-y-2 mt-4">
            <p className="text-xs text-[#888888] uppercase tracking-wide">
              Not Installed
            </p>
            <div className="space-y-2">
              {unavailableWallets.map((wallet) => (
                <WalletButton
                  key={wallet.id}
                  wallet={wallet}
                  isSelected={false}
                  isConnecting={false}
                  onClick={() => handleSelectWallet(wallet)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Loading state - using hardcoded colors */}
        {wallets.length === 0 && (
          <div className="py-8 flex flex-col items-center gap-3">
            <Spinner size="md" />
            <p className="text-sm text-[#888888]">
              Detecting wallets...
            </p>
          </div>
        )}

        {/* Help text - using hardcoded colors */}
        <div className="mt-6 pt-4 border-t border-[#262626]">
          <p className="text-xs text-[#888888] text-center">
            New to Stellar?{' '}
            <a
              href="https://www.stellar.org/learn/intro-to-stellar"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#5865F2] hover:underline"
            >
              Learn more
            </a>
          </p>
        </div>
      </Modal.Body>
    </Modal>
  );
}

// =============================================================================
// WalletButton Subcomponent
// =============================================================================

interface WalletButtonProps {
  wallet: ISupportedWallet;
  isSelected: boolean;
  isConnecting: boolean;
  onClick: () => void;
}

function WalletButton({
  wallet,
  isSelected,
  isConnecting,
  onClick,
}: WalletButtonProps) {
  // Using INLINE styles to guarantee visibility - no CSS variable dependencies
  const buttonStyle: React.CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '16px',
    borderRadius: '12px',
    border: isSelected ? '2px solid #FAFAFA' : '2px solid #404040',
    backgroundColor: isSelected ? 'rgba(250, 250, 250, 0.1)' : '#1C1C1C',
    cursor: wallet.isAvailable ? 'pointer' : 'pointer',
    opacity: wallet.isAvailable ? 1 : 0.6,
    transition: 'all 150ms ease',
  };

  const nameStyle: React.CSSProperties = {
    color: '#FFFFFF',
    fontWeight: 500,
    fontSize: '16px',
  };

  const subtextStyle: React.CSSProperties = {
    color: '#888888',
    fontSize: '12px',
    marginTop: '2px',
  };

  return (
    <button
      onClick={onClick}
      disabled={isConnecting}
      style={buttonStyle}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = '#5865F2';
        e.currentTarget.style.borderColor = '#5865F2';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = isSelected ? 'rgba(250, 250, 250, 0.1)' : '#1C1C1C';
        e.currentTarget.style.borderColor = isSelected ? '#FAFAFA' : '#404040';
      }}
    >
      {/* Wallet Icon */}
      <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '50%',
        overflow: 'hidden',
        backgroundColor: '#262626',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {wallet.icon ? (
          <img
            src={wallet.icon}
            alt={wallet.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <svg style={{ width: '20px', height: '20px', color: '#888888' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 11-6 0H5.25A2.25 2.25 0 003 12m18 0v6a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 9m18 0V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v3"
            />
          </svg>
        )}
      </div>

      {/* Wallet Info */}
      <div style={{ flex: 1, textAlign: 'left' }}>
        <p style={nameStyle}>
          {wallet.name}
        </p>
        {!wallet.isAvailable && (
          <p style={subtextStyle}>
            Click to install
          </p>
        )}
      </div>

      {/* Status */}
      <div style={{ flexShrink: 0 }}>
        {isConnecting ? (
          <Spinner size="sm" />
        ) : wallet.isAvailable ? (
          <svg
            style={{ width: '20px', height: '20px', color: '#888888' }}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 5l7 7-7 7"
            />
          </svg>
        ) : (
          <span style={{
            fontSize: '12px',
            padding: '4px 8px',
            borderRadius: '9999px',
            backgroundColor: '#262626',
            color: '#888888',
          }}>
            Install
          </span>
        )}
      </div>
    </button>
  );
}
