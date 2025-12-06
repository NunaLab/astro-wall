# Astro Wall - Architecture

> **MANTRA**: Escalable, Robusto, Modular, Fluido

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │   Next.js   │  │   React     │  │    Wallet Provider      │  │
│  │  App Router │  │  Context    │  │  (Freighter/WalletKit)  │  │
│  └──────┬──────┘  └──────┬──────┘  └───────────┬─────────────┘  │
│         │                │                      │                │
│         └────────────────┼──────────────────────┘                │
│                          │                                       │
│  ┌───────────────────────▼───────────────────────────────────┐  │
│  │                   SERVICE LAYER                            │  │
│  │  soroban.service │ pixel.service │ horizon.service         │  │
│  └───────────────────────┬───────────────────────────────────┘  │
└──────────────────────────┼───────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    STELLAR NETWORK                               │
│  ┌─────────────────────┐    ┌─────────────────────────────────┐ │
│  │    Soroban RPC      │    │         Horizon API             │ │
│  │  (Smart Contracts)  │    │    (Account/Transaction Data)   │ │
│  └──────────┬──────────┘    └─────────────────────────────────┘ │
│             │                                                    │
│  ┌──────────▼──────────────────────────────────────────────────┐│
│  │                   SMART CONTRACTS                            ││
│  │  ┌────────────────────┐  ┌────────────────────────────────┐ ││
│  │  │  pixel-grid-core   │  │      pixel-grid-rental         │ ││
│  │  │  - buy_pixel       │  │      - list_for_rent           │ ││
│  │  │  - set_color       │  │      - rent                    │ ││
│  │  │  - merge_area      │  │      - end_rental              │ ││
│  │  │  - get_pixel       │  │      - get_rental_info         │ ││
│  │  └────────────────────┘  └────────────────────────────────┘ ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    EXTERNAL SERVICES                             │
│  ┌─────────────────┐  ┌─────────────────────────────────────┐   │
│  │   IPFS/Pinata   │  │         Upstash Redis               │   │
│  │  (Image Store)  │  │      (Cache Layer - Optional)       │   │
│  └─────────────────┘  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Design Principles

### 1. Decentralization First
- **No backend servers** - All state lives on-chain
- **No databases** - Blockchain is source of truth
- **No auth servers** - Wallet signatures for identity
- Redis is ONLY for caching, never authoritative

### 2. Modular Architecture
```
frontend/src/
├── core/           # Business logic, reusable across features
│   ├── config/     # Environment, constants
│   ├── contracts/  # TypeScript types matching Rust
│   ├── providers/  # Global state (Wallet, Pixel, Transaction)
│   └── services/   # Blockchain interaction layer
├── features/       # Self-contained feature modules
│   ├── canvas/     # Canvas rendering
│   ├── pixel/      # Pixel interactions
│   └── wallet/     # Wallet UI
└── shared/         # UI components, utilities
```

### 3. Type Safety Across Stack
```
Rust Struct (contracts)
        ↓
TypeScript Interface (frontend/src/core/contracts/types.ts)
        ↓
Service Layer (typed RPC calls)
        ↓
UI Components (typed props)
```

### 4. Transaction State Machine
```
IDLE → PENDING → SIGNING → SUBMITTING → CONFIRMING → SUCCESS
                                              ↓
                                           ERROR
```

## Data Flow

### Buying a Pixel
```
1. User clicks pixel on canvas
2. PixelModal opens with price info
3. User clicks "Buy"
4. WalletProvider.signTransaction()
   → Freighter prompts for signature
5. pixel.service.buyPixel(x, y, price)
   → soroban.service.submitTransaction()
6. TransactionProvider updates state
7. PixelProvider refreshes pixel data
8. Canvas re-renders with new owner
```

### Reading Pixel Data
```
1. Canvas component mounts
2. PixelProvider.loadGridConfig()
   → pixel.service.getGridConfig()
3. Canvas requests visible pixels
   → pixel.service.getPixel(x, y)
   → Check Redis cache first (if available)
   → Fallback to Soroban RPC
4. Canvas renders pixel colors
```

## Smart Contract Design

### pixel-grid-core
```rust
// Storage Keys
GRID_CONFIG: GridConfig      // Grid dimensions, default color
PIXELS: Map<u32, PixelData>  // Pixel ID → Data
OWNER_PIXELS: Map<Address, Vec<u32>>  // Owner → Pixel IDs

// Key Functions
fn buy_pixel(buyer: Address, x: u32, y: u32) -> Result<()>
fn set_color(owner: Address, x: u32, y: u32, color: u32) -> Result<()>
fn merge_area(owner: Address, pixels: Vec<(u32, u32)>) -> Result<()>
fn get_pixel(x: u32, y: u32) -> Option<PixelData>
```

### pixel-grid-rental
```rust
// Storage Keys
RENTALS: Map<u32, RentalInfo>     // Pixel ID → Rental info
ACTIVE_RENTALS: Map<Address, Vec<u32>>  // Renter → Rented pixels

// Key Functions
fn list_for_rent(owner: Address, pixel_id: u32, price: i128, duration: u64)
fn rent(renter: Address, pixel_id: u32) -> Result<()>
fn end_rental(pixel_id: u32) -> Result<()>
```

## State Management

### WalletProvider
```typescript
interface WalletState {
  address: string | null;
  network: 'testnet' | 'mainnet';
  isConnected: boolean;
  isConnecting: boolean;
}
```

### PixelProvider
```typescript
interface PixelState {
  gridConfig: GridConfig | null;
  selectedPixel: { x: number; y: number } | null;
  pixelCache: Map<string, PixelData>;
  isLoading: boolean;
}
```

### TransactionProvider
```typescript
interface TransactionState {
  pending: Transaction[];
  history: Transaction[];
  current: Transaction | null;
}
```

## Scalability Considerations

### Current Limits
- Grid: 1000x1000 pixels (1M total)
- Concurrent users: Limited by Soroban RPC rate limits
- Transaction throughput: ~1000 TPS on Stellar

### Future Scaling
1. **Pixel Batching**: Merge adjacent pixels into regions
2. **Layer 2**: Off-chain pixel updates, periodic on-chain commits
3. **Sharding**: Multiple grid contracts for different regions
4. **CDN Caching**: Cache read-only pixel data globally

## Security Model

### Authentication
- Wallet signature = identity proof
- No passwords, no sessions
- Each transaction requires fresh signature

### Authorization
- Contract enforces ownership rules
- Only owner can modify pixel color
- Only owner can list for rent
- Rental temporarily delegates color control

### Data Integrity
- All state on blockchain (immutable history)
- IPFS for images (content-addressed, tamper-proof)
- Frontend validates all data from chain

## Error Handling Strategy

### Network Errors
```typescript
try {
  await sorobanService.submitTransaction(tx);
} catch (error) {
  if (error.code === 'TIMEOUT') {
    // Retry with exponential backoff
  } else if (error.code === 'RATE_LIMITED') {
    // Queue and retry later
  } else {
    // Show user-friendly error
  }
}
```

### Transaction Errors
```typescript
const result = await simulateTransaction(tx);
if (result.error) {
  // Parse Soroban error code
  // Map to user-friendly message
  // Don't submit failed simulation
}
```

## Performance Optimizations

1. **Lazy Loading**: Load pixels only in viewport
2. **Debounced Updates**: Batch rapid color changes
3. **Optimistic UI**: Update UI before confirmation
4. **Service Worker**: Cache static assets
5. **Redis Layer**: Cache frequently accessed pixels
