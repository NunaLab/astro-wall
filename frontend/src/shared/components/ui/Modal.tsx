'use client';

// =============================================================================
// Modal Component - Minimalist Museum Style
// =============================================================================

import { ReactNode, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/shared/utils/cn';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  showCloseButton?: boolean;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  children,
  className,
  showCloseButton = true,
  closeOnBackdrop = true,
  closeOnEscape = true,
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  // Handle escape key
  useEffect(() => {
    if (!closeOnEscape || !isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, closeOnEscape]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Focus trap
  useEffect(() => {
    if (!isOpen || !modalRef.current) return;

    const focusableElements = modalRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleTab);
    firstElement?.focus();

    return () => document.removeEventListener('keydown', handleTab);
  }, [isOpen]);

  // Handle backdrop click
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (closeOnBackdrop && e.target === e.currentTarget) {
        onClose();
      }
    },
    [closeOnBackdrop, onClose]
  );

  if (!isOpen) return null;

  // Using HARDCODED colors to guarantee visibility (CSS variables may not load properly)
  const modalContent = (
    <div
      className={cn(
        'fixed inset-0',
        'z-50',
        // Desktop: center modal, Mobile: align to bottom
        'flex items-end sm:items-center justify-center',
        'sm:p-4'
      )}
      onClick={handleBackdropClick}
      aria-modal="true"
      role="dialog"
    >
      {/* Backdrop */}
      <div
        className={cn(
          'absolute inset-0',
          'bg-black/80',
          'backdrop-blur-sm',
          'animate-in fade-in duration-200'
        )}
      />

      {/* Modal Content - Bottom sheet on mobile, centered modal on desktop */}
      <div
        ref={modalRef}
        className={cn(
          'relative',
          'z-[60]',
          'w-full sm:max-w-md',
          'max-h-[85vh] sm:max-h-[90vh]',
          'overflow-auto',
          'bg-[#141414]',           // Hardcoded surface color
          'border border-[#262626]', // Hardcoded border color
          // Mobile: round top corners only, Desktop: all corners rounded
          'rounded-t-2xl sm:rounded-xl',
          'shadow-2xl',
          'p-5 sm:p-6',
          // Mobile: slide up animation, Desktop: zoom in
          'animate-in sm:zoom-in-95 fade-in duration-200',
          'slide-in-from-bottom-4 sm:slide-in-from-bottom-0',
          className
        )}
      >
        {/* Drag handle for mobile bottom sheet */}
        <div className="sm:hidden flex justify-center mb-3">
          <div className="w-10 h-1 rounded-full bg-[#262626]" />
        </div>

        {showCloseButton && (
          <button
            onClick={onClose}
            className={cn(
              'absolute top-4 right-4',
              'p-2 sm:p-1', // Larger touch target on mobile
              'min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0',
              'flex items-center justify-center',
              'text-[#888888]',           // Hardcoded muted text
              'hover:text-[#FAFAFA]',      // Hardcoded primary text
              'transition-colors',
              'rounded-lg',
              'hover:bg-[#1C1C1C]',        // Hardcoded elevated surface
              'focus:outline-none',
              'focus-visible:ring-2',
              'focus-visible:ring-[#5865F2]' // Hardcoded accent
            )}
            aria-label="Close modal"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
        {children}
      </div>
    </div>
  );

  // Render in portal
  if (typeof window === 'undefined') return null;
  return createPortal(modalContent, document.body);
}

// Modal subcomponents for structure
Modal.Header = function ModalHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-6', className)}>
      {children}
    </div>
  );
};

Modal.Title = function ModalTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        'text-xl font-semibold',
        'text-[#FAFAFA]',  // Hardcoded primary text
        className
      )}
    >
      {children}
    </h2>
  );
};

Modal.Description = function ModalDescription({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'mt-1 text-sm',
        'text-[#888888]',  // Hardcoded muted text
        className
      )}
    >
      {children}
    </p>
  );
};

Modal.Body = function ModalBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn('space-y-4', className)}>{children}</div>;
};

Modal.Footer = function ModalFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mt-6 flex gap-3 justify-end', className)}>
      {children}
    </div>
  );
};
