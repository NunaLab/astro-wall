# Astro Wall - Claude Configuration

> **MANTRA**: Escalable, Robusto, Modular, Fluido
> Todo código debe seguir estos principios fundamentales.

## Project Overview

Astro Wall is a **100% decentralized community-driven digital canvas** built on Stellar/Soroban. Users can buy, customize, and trade pixels on a shared canvas. No companies, no intermediaries - fully community-owned.

## ⚠️ CRITICAL: Contract/TypeScript Synchronization

**TypeScript types in `frontend/src/core/contracts/types.ts` MUST always match Rust structs in `contracts/*/src/lib.rs`.**

Before ANY contract deployment:
1. Run `/validate-sync` to verify type parity
2. Update TypeScript types if contracts changed
3. Test frontend with new types before deploy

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
- **Framework**: Next.js 16.0.7 with App Router, React 19.2.0
- **Language**: TypeScript 5 (strict mode, ES2020 target)
- **Styling**: Tailwind CSS 4 with CSS custom properties (dark museum theme)
- **State**: React Context API with Reducers (no external libraries)

### Wallet & Blockchain Integration
- **Freighter API**: @stellar/freighter-api v6.0.1
- **Stellar SDK**: @stellar/stellar-sdk v14.4.1
- **Wallet Kit**: @creit.tech/stellar-wallets-kit v1.9.5

### Additional Dependencies
- **Redis Cache**: @upstash/redis v1.35.7 (pixel caching layer)
- **Image Handling**: react-dropzone v14.3.8, react-image-crop v11.0.10
- **IPFS**: multiformats v13.4.1 (CID handling for pixel images)

## Project Structure

```
astro-wall/
├── contracts/                   # Soroban smart contracts
│   ├── pixel-grid-core/        # Main pixel contract
│   └── pixel-grid-rental/      # Rental extension
├── frontend/                    # Next.js frontend
│   └── src/
│       ├── app/                # Next.js App Router pages
│       │   └── api/            # API routes (Redis, IPFS)
│       ├── core/               # Business logic
│       │   ├── config/         # Environment, constants, redis, wallet-kit
│       │   ├── contracts/      # TypeScript types for contracts
│       │   ├── providers/      # React Context providers
│       │   └── services/       # Soroban RPC, Horizon, IPFS, image processing
│       ├── features/           # Feature modules
│       │   ├── canvas/         # PixelCanvas component
│       │   ├── pixel/          # PixelModal, ColorPicker, ImageUpload, Rental
│       │   ├── wallet/         # Wallet connection components
│       │   └── transactions/   # TransactionToast
│       ├── shared/             # Shared components
│       │   ├── components/ui/  # Button, Modal, Spinner, Toast
│       │   └── components/layout/
│       └── styles/tokens.css   # Design system tokens
├── docs/                        # Architecture & reference docs
│   ├── architecture.md         # System design decisions
│   ├── contract-interfaces.md  # Soroban contract patterns
│   └── deployment-checklist.md # Pre-deploy verification
├── .claude/                     # Claude Code configuration
│   ├── commands/               # Custom slash commands
│   ├── agents/                 # Specialized subagents
│   └── hooks/                  # Automation scripts
└── scripts/                    # Deployment scripts
```

## Quick Command Reference

```bash
# Frontend
cd frontend && npm run dev          # Start dev server
cd frontend && npm run build        # Production build
cd frontend && npm run lint         # ESLint check

# Contracts
cd contracts && cargo build --release --target wasm32-unknown-unknown
cd contracts && cargo test          # Run all contract tests

# Deployment
./scripts/deploy.sh                 # Deploy to testnet
```

## Slash Commands Available

| Command | Description |
|---------|-------------|
| `/build-frontend` | Build and verify Next.js frontend |
| `/test-contracts` | Run Soroban contract tests |
| `/check-contract` | Verify deployed contract is responding |
| `/deploy-contracts` | Deploy contracts to testnet/mainnet |
| `/soroban-docs` | Fetch latest Soroban documentation |
| `/validate-sync` | Validate TS types match Rust structs |
| `/simulate-tx` | Simulate transaction before execution |
| `/audit-deps` | Security audit of dependencies |

## Key Patterns

### Soroban Service Layer
All contract interactions go through `core/services/`:
- `soroban.service.ts`: Base RPC client, transaction handling
- `pixel.service.ts`: Pixel operations (buy, setColor, getPixel)
- `horizon.service.ts`: Account info, transaction history
- `ipfs.service.ts`: IPFS pinning for pixel images
- `image-processing.service.ts`: Image optimization

### State Management
- `WalletProvider`: Freighter connection, network validation
- `PixelProvider`: Pixel cache, selection, grid config
- `TransactionProvider`: Transaction queue and status

### Contract Types Mapping
```typescript
// frontend/src/core/contracts/types.ts
interface PixelData {
  owner: string;      // → Address in Rust
  color: number;      // → u32 in Rust
  price: bigint;      // → i128 in Rust (stroops)
  ipfs_hash: string;  // → String in Rust
}
```

## Environment Variables

Required in `.env.local`:
```bash
NEXT_PUBLIC_STELLAR_NETWORK=testnet
NEXT_PUBLIC_STELLAR_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_HORIZON_URL=https://horizon-testnet.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID=CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID=CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG

# Redis (optional, for caching)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

## Coding Standards

### TypeScript
- Use strict mode, no `any` unless absolutely necessary
- Prefer interfaces over types for objects
- Use `bigint` for Stellar amounts (stroops: 1 XLM = 10,000,000)
- Always handle null/undefined explicitly
- Export types from `core/contracts/types.ts`

### React
- Prefer server components when possible
- Use `'use client'` only when needed (wallet, canvas, interactions)
- Custom hooks in providers, not separate hooks files
- Memoize expensive computations with useCallback/useMemo
- Error boundaries around wallet/blockchain operations

### Styling
- Use CSS custom properties from `tokens.css`
- Dark theme is default (museo minimalista)
- Use Tailwind utilities with CSS vars: `bg-[var(--color-background)]`
- Mobile-first responsive design

### Soroban/Stellar
- Always simulate transactions before executing
- Handle transaction states: pending → signing → submitting → confirming → success/error
- Use stroops for precision (never floating point for money)
- Never hardcode contract IDs, use env vars
- Validate network match between wallet and app

## Architecture Decisions

See @docs/architecture.md for detailed system design.

Key decisions:
1. **No backend servers** - All logic on-chain or client-side
2. **Redis for caching only** - Source of truth is always blockchain
3. **Freighter-first** - Primary wallet, with Wallet Kit for alternatives
4. **Context over Redux** - Simpler state for our use case
5. **Feature-based structure** - Colocate related code

## Testing

### Contract Tests
```bash
cd contracts && cargo test
```
Coverage: buy_pixel, set_color, merge_area, IPFS integration, rental flows

### Frontend (Manual + Future E2E)
1. Start dev server: `npm run dev`
2. Connect Freighter wallet (testnet)
3. Get test XLM from Friendbot
4. Buy a pixel, change color, verify transaction

## Deployment Checklist

See @docs/deployment-checklist.md for complete pre-deploy verification.

Quick checklist:
- [ ] `/validate-sync` passes
- [ ] `/test-contracts` all green
- [ ] `/build-frontend` succeeds
- [ ] `/audit-deps` no critical vulnerabilities
- [ ] Environment variables configured
- [ ] Wallet network matches target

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

### Transaction simulation fails
- Check account has sufficient XLM
- Verify contract is deployed and initialized
- Check RPC endpoint is responding

## Security Considerations

1. **Never commit secrets** - Use `.env.local` (gitignored)
2. **Validate all user input** - Especially pixel coordinates and colors
3. **Simulate before execute** - Prevent unexpected gas costs
4. **Network validation** - Prevent testnet/mainnet confusion
5. **Type safety** - Strict TypeScript catches errors early

## Contributing

1. Create feature branch from `main`
2. Follow coding standards above
3. Run `/test-contracts` and `/build-frontend`
4. Create PR with description of changes
5. Wait for Claude Code review in CI
