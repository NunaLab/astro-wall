'use client';

// =============================================================================
// Toast Component - Transaction Notifications
// =============================================================================

import { ReactNode, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/shared/utils/cn';

type ToastType = 'info' | 'success' | 'error' | 'warning' | 'loading';

interface ToastProps {
  type?: ToastType;
  title: string;
  message?: string;
  isVisible: boolean;
  onClose?: () => void;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

const typeStyles: Record<ToastType, { icon: ReactNode; borderColor: string }> = {
  info: {
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    borderColor: 'border-l-[var(--color-info)]',
  },
  success: {
    icon: (
      <svg className="w-5 h-5 text-[var(--color-success)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
    ),
    borderColor: 'border-l-[var(--color-success)]',
  },
  error: {
    icon: (
      <svg className="w-5 h-5 text-[var(--color-error)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
      </svg>
    ),
    borderColor: 'border-l-[var(--color-error)]',
  },
  warning: {
    icon: (
      <svg className="w-5 h-5 text-[var(--color-warning)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    ),
    borderColor: 'border-l-[var(--color-warning)]',
  },
  loading: {
    icon: (
      <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    ),
    borderColor: 'border-l-[var(--color-accent)]',
  },
};

// Client-side detection using useSyncExternalStore (recommended React pattern)
const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function useIsClient() {
  return useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
}

export function Toast({
  type = 'info',
  title,
  message,
  isVisible,
  onClose,
  duration,
  action,
}: ToastProps) {
  const isClient = useIsClient();

  // Auto dismiss
  useEffect(() => {
    if (!isVisible || !duration || !onClose) return;

    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [isVisible, duration, onClose]);

  const { icon, borderColor } = typeStyles[type];

  const toastContent = (
    <div
      role="alert"
      aria-live="polite"
      className={cn(
        'fixed bottom-4 right-4',
        'z-[var(--z-toast)]',
        'transition-all duration-300',
        isVisible
          ? 'translate-y-0 opacity-100'
          : 'translate-y-4 opacity-0 pointer-events-none'
      )}
    >
      <div
        className={cn(
          'flex items-start gap-3',
          'min-w-[320px] max-w-md',
          'p-4',
          'bg-[var(--color-surface-elevated)]',
          'border border-[var(--color-border)]',
          'border-l-4',
          borderColor,
          'rounded-[var(--radius-lg)]',
          'shadow-[var(--shadow-xl)]'
        )}
      >
        <div className="flex-shrink-0 mt-0.5">{icon}</div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {title}
          </p>
          {message && (
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">{message}</p>
          )}
          {action && (
            <button
              onClick={action.onClick}
              className="mt-2 text-sm font-medium text-[var(--color-accent)] hover:underline"
            >
              {action.label}
            </button>
          )}
        </div>

        {onClose && type !== 'loading' && (
          <button
            onClick={onClose}
            aria-label="Close notification"
            className={cn(
              'flex-shrink-0',
              'p-1',
              'text-[var(--color-text-muted)]',
              'hover:text-[var(--color-text-primary)]',
              'transition-colors',
              'rounded'
            )}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );

  // Render without portal during SSR, with portal on client
  if (!isClient) {
    return toastContent;
  }

  return createPortal(toastContent, document.body);
}
