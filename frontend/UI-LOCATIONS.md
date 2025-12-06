# Astro Wall - UI Modification Reference

## Where to Change Things

This document shows EXACTLY where to modify UI elements in the codebase.

---

## Wallet Modal (Stellar Wallet Kit)

**Library**: `@creit.tech/stellar-wallets-kit`
**Type**: Lit Elements (Light DOM, NOT Shadow DOM)

### CSS Styling Location
`src/app/globals.css` - Lines 556-743

**Key CSS Selectors**:
```css
/* Modal container */
stellar-wallets-modal { }
stellar-wallets-modal dialog { }

/* Wallet list items (buttons) */
stellar-wallets-modal .wallets-body__item { }

/* Text styles */
stellar-wallets-modal .dialog-text { }
stellar-wallets-modal .dialog-text-solid { }

/* Fallback - all buttons inside modal */
stellar-wallets-modal button { }
```

### Theme Configuration
`src/core/config/wallet-kit.ts` - Lines 40-60

```typescript
const DARK_MODAL_THEME: IModalTheme = {
  bgColor: '#1a1a2e',
  textColor: '#e0e0e0',
  solidTextColor: '#ffffff',
  // ... etc
};
```

### Modal Trigger
`src/core/providers/WalletProvider.tsx` - `connect()` function

---

## Header Component

**Location**: `src/shared/components/layout/Header.tsx`

**What it contains**:
- Logo and branding (lines 49-68)
- Grid stats: Total Pixels, Base Price, Network (lines 70-98)
- Wallet connection button / disconnect (lines 100-150)
- Owned pixels counter (lines 27-37)

---

## Pixel Canvas

**Location**: `src/features/canvas/components/PixelCanvas.tsx`

**Key sections**:
- Canvas drawing logic: `drawCanvas()` function
- Price zone overlays: lines where zone colors are defined
- Zoom controls: Bottom-right of canvas
- Zone legend: Top-right popup

### Zone Colors
Look for `ZONE_COLORS` or zone-related styles in PixelCanvas.tsx:
- Premium zone: Gold/Yellow overlay
- Standard zone: Blue overlay
- Exterior zone: Gray overlay

---

## Pixel Modal (Purchase/Edit Dialog)

**Location**: `src/features/pixel/components/PixelModal.tsx`

**What it contains**:
- Pixel info display
- Color picker
- Buy/update buttons
- Image upload functionality

---

## Design Tokens (Colors, Spacing, etc.)

**Location**: `src/styles/tokens.css`

**Key variables**:
```css
--color-background: #0A0A0A;
--color-surface: #141414;
--color-surface-elevated: #1C1C1C;
--color-accent: #5865F2;
--color-text-primary: #FAFAFA;
--color-text-secondary: #A8A8A8;
--color-border: #262626;
```

---

## Shared UI Components

**Location**: `src/shared/components/ui/`

| Component | File |
|-----------|------|
| Button | `Button.tsx` |
| Modal | `Modal.tsx` |
| Spinner | `Spinner.tsx` |

---

## Providers (State Management)

**Location**: `src/core/providers/`

| Provider | Purpose |
|----------|---------|
| `WalletProvider.tsx` | Wallet connection, address, network |
| `PixelProvider.tsx` | Pixel data, selection, grid config |
| `TransactionProvider.tsx` | Transaction queue and status |

---

## Services (Contract Interactions)

**Location**: `src/core/services/`

| Service | Purpose |
|---------|---------|
| `soroban.service.ts` | Base RPC client |
| `pixel.service.ts` | Pixel operations (buy, setColor, etc.) |
| `rental.service.ts` | Rental operations |

---

## Quick Reference: Common Tasks

### Change Wallet Modal Colors
1. Open `src/app/globals.css`
2. Find `/* STELLAR WALLETS KIT - EXACT CLASS SELECTORS */`
3. Modify colors in those selectors

### Change App Theme Colors
1. Open `src/styles/tokens.css`
2. Modify CSS custom properties

### Change Header Layout
1. Open `src/shared/components/layout/Header.tsx`
2. Modify the JSX structure

### Change Canvas Behavior
1. Open `src/features/canvas/components/PixelCanvas.tsx`
2. Look for the function you want to modify

### Change Pixel Modal Behavior
1. Open `src/features/pixel/components/PixelModal.tsx`
2. Modify the component logic
