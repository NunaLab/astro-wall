# Astro Wall - Claude Configuration

## Project Overview

Astro Wall is a **100% decentralized community-driven digital canvas** built on Stellar/Soroban. Users can buy, customize, and trade pixels on a shared canvas. No companies, no intermediaries - fully community-owned.

## Tech Stack

### Smart Contracts (Rust/Soroban)
- **Location**: `contracts/`
- **SDK**: soroban-sdk v21.0.0
- **Contracts**:
  - `pixel-grid-core`: Main contract for pixel ownership, colors, merging
  - `pixel-grid-rental`: Rental system for temporary pixel access
- **Testnet Deployed**:
  - Core: `CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2`
  - Rental: `CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG`

### Frontend (Next.js)
- **Location**: `frontend/`
- **Framework**: Next.js 16 with App Router, React 19
- **Language**: TypeScript 5 (strict mode, ES2020 target)
- **Styling**: Tailwind CSS 4 with CSS custom properties (dark museum theme)
- **State**: React Context API with Reducers (no external libraries)
- **Wallet**: Freighter (@stellar/freighter-api v6.0.1)
- **Stellar SDK**: @stellar/stellar-sdk v14.4.1

## Project Structure

```
astro-wall/
├── contracts/                   # Soroban smart contracts
│   ├── pixel-grid-core/        # Main pixel contract
│   └── pixel-grid-rental/      # Rental extension
├── frontend/                    # Next.js frontend
│   └── src/
│       ├── app/                # Next.js App Router pages
│       ├── core/               # Business logic
│       │   ├── config/         # Environment & constants
│       │   ├── contracts/      # TypeScript types for contracts
│       │   ├── providers/      # React Context providers
│       │   └── services/       # Soroban RPC services
│       ├── features/           # Feature modules
│       │   ├── canvas/         # PixelCanvas component
│       │   ├── pixel/          # PixelModal, ColorPicker
│       │   └── transactions/   # TransactionToast
│       ├── shared/             # Shared components
│       │   ├── components/ui/  # Button, Modal, Spinner
│       │   ├── components/layout/
│       │   └── utils/
│       └── styles/tokens.css   # Design system tokens
└── scripts/                    # Deployment scripts
```

## Development Commands

### Frontend
```bash
cd frontend
npm install              # Install dependencies
npm run dev              # Start dev server (http://localhost:3000)
npm run build            # Production build
npm run lint             # ESLint check
npm run type-check       # TypeScript check (if configured)
```

### Contracts
```bash
cd contracts
cargo build --release --target wasm32-unknown-unknown  # Build WASM
cargo test               # Run contract tests
stellar contract deploy  # Deploy to testnet (see scripts/deploy.sh)
```

## Key Patterns

### Soroban Service Layer
All contract interactions go through `core/services/`:
- `soroban.service.ts`: Base RPC client, transaction handling
- `pixel.service.ts`: Pixel operations (buy, setColor, getPixel)
- `rental.service.ts`: Rental operations

### State Management
- `WalletProvider`: Freighter connection, network validation
- `PixelProvider`: Pixel cache, selection, grid config
- `TransactionProvider`: Transaction queue and status

### Contract Types
TypeScript types in `core/contracts/types.ts` map to Rust structs. Keep them synchronized when contract changes.

### Environment Variables
Required in `.env.local`:
```
NEXT_PUBLIC_STELLAR_NETWORK=testnet
NEXT_PUBLIC_STELLAR_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID=CAYGGLFB...
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID=CDBTB7W...
```

## Coding Standards

### TypeScript
- Use strict mode, no `any` unless absolutely necessary
- Prefer interfaces over types for objects
- Use `bigint` for Stellar amounts (stroops)
- Always handle null/undefined explicitly

### React
- Prefer server components when possible
- Use `'use client'` only when needed (wallet, canvas, interactions)
- Custom hooks in providers, not separate hooks files
- Memoize expensive computations with useCallback/useMemo

### Styling
- Use CSS custom properties from `tokens.css`
- Dark theme is default (museo minimalista)
- Use Tailwind utilities with CSS vars: `bg-[var(--color-background)]`

### Soroban/Stellar
- Always simulate transactions before executing
- Handle transaction states: pending → signing → submitting → confirming → success/error
- Use stroops (1 XLM = 10,000,000 stroops) for precision
- Never hardcode contract IDs, use env vars

## Testing

### Contract Tests
```bash
cd contracts && cargo test
```

### Frontend (Manual)
1. Start dev server: `npm run dev`
2. Connect Freighter wallet (testnet)
3. Get test XLM from Friendbot
4. Buy a pixel, change color, verify transaction

## Deployment

### Testnet
```bash
./scripts/deploy.sh  # Deploys contracts and generates .env.local
```

### Mainnet
1. Update `.env.local` with mainnet URLs
2. Deploy contracts with funded mainnet account
3. Update contract IDs in env
4. Build and deploy frontend

## Common Issues

### "Failed to load grid configuration"
- Check contract IDs in `.env.local`
- Verify Soroban RPC URL is accessible
- Check browser console for specific errors

### Canvas not rendering
- Ensure gridConfig is loaded before drawing
- Check DEFAULT_PIXEL_COLOR constant (should be 0x1a1a2e)
- Canvas uses hex colors directly, not CSS vars

### Wallet connection issues
- Ensure Freighter is installed
- Check network matches (testnet/mainnet)
- Verify user has XLM for transaction fees
