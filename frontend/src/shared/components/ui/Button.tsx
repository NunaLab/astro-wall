'use client';

// =============================================================================
// Button Component - Using INLINE STYLES for guaranteed visibility
// =============================================================================

import { forwardRef, ButtonHTMLAttributes, ReactNode, CSSProperties } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

// Inline styles for each variant - GUARANTEED to work
const getVariantStyles = (variant: ButtonVariant, isDisabled: boolean): CSSProperties => {
  const styles: Record<ButtonVariant, CSSProperties> = {
    primary: {
      backgroundColor: isDisabled ? '#404040' : '#FAFAFA',
      color: '#0A0A0A',
      border: 'none',
    },
    secondary: {
      backgroundColor: isDisabled ? '#161616' : '#1C1C1C',
      color: isDisabled ? '#525252' : '#FAFAFA',
      border: `2px solid ${isDisabled ? '#262626' : '#404040'}`,
    },
    ghost: {
      backgroundColor: 'transparent',
      color: isDisabled ? '#525252' : '#FAFAFA',
      border: 'none',
    },
    danger: {
      backgroundColor: '#EF4444',
      color: '#FFFFFF',
      border: 'none',
    },
  };
  return styles[variant];
};

const getSizeStyles = (size: ButtonSize): CSSProperties => {
  const styles: Record<ButtonSize, CSSProperties> = {
    sm: {
      minHeight: '44px',
      height: 'auto',
      padding: '8px 12px',
      fontSize: '14px',
      gap: '6px',
      borderRadius: '6px',
    },
    md: {
      minHeight: '44px',
      height: 'auto',
      padding: '8px 16px',
      fontSize: '14px',
      gap: '8px',
      borderRadius: '8px',
    },
    lg: {
      minHeight: '48px',
      height: 'auto',
      padding: '12px 24px',
      fontSize: '16px',
      gap: '10px',
      borderRadius: '8px',
    },
  };
  return styles[size];
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      className: _className,
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      style,
      onMouseEnter,
      onMouseLeave,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    const baseStyles: CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontWeight: 500,
      cursor: isDisabled ? 'not-allowed' : 'pointer',
      opacity: isDisabled ? 0.5 : 1,
      transition: 'all 150ms ease',
      outline: 'none',
      width: fullWidth ? '100%' : 'auto',
      ...getSizeStyles(size),
      ...getVariantStyles(variant, isDisabled),
      ...style,
    };

    // Hover handlers for interactive styles
    const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!isDisabled) {
        if (variant === 'primary') {
          e.currentTarget.style.backgroundColor = '#E5E5E5';
        } else if (variant === 'secondary') {
          e.currentTarget.style.backgroundColor = '#262626';
          e.currentTarget.style.borderColor = '#FAFAFA';
        } else if (variant === 'ghost') {
          e.currentTarget.style.backgroundColor = '#1C1C1C';
        } else if (variant === 'danger') {
          e.currentTarget.style.backgroundColor = '#991B1B';
        }
      }
      onMouseEnter?.(e);
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!isDisabled) {
        const variantStyles = getVariantStyles(variant, false);
        e.currentTarget.style.backgroundColor = variantStyles.backgroundColor as string;
        if (variant === 'secondary') {
          e.currentTarget.style.borderColor = '#404040';
        }
      }
      onMouseLeave?.(e);
    };

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        style={baseStyles}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        {...props}
      >
        {isLoading ? (
          <>
            <LoadingSpinner />
            <span>Loading...</span>
          </>
        ) : (
          <>
            {leftIcon && <span style={{ flexShrink: 0 }}>{leftIcon}</span>}
            {children}
            {rightIcon && <span style={{ flexShrink: 0 }}>{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

// Loading spinner for button
function LoadingSpinner() {
  return (
    <svg
      style={{
        animation: 'spin 1s linear infinite',
        height: '16px',
        width: '16px',
      }}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        style={{ opacity: 0.25 }}
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        style={{ opacity: 0.75 }}
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </svg>
  );
}
