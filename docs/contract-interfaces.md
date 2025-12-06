# Astro Wall - Contract Interfaces

## Overview

This document defines the interface between Rust smart contracts and TypeScript frontend.
**CRITICAL**: Keep this synchronized with actual contract implementations.

## Core Contract: pixel-grid-core

### Contract ID (Testnet)
```
CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2
```

### Data Structures

#### Rust
```rust
#[contracttype]
pub struct GridConfig {
    pub width: u32,
    pub height: u32,
    pub default_color: u32,
    pub base_price: i128,  // In stroops
    pub admin: Address,
}

#[contracttype]
pub struct PixelData {
    pub owner: Address,
    pub color: u32,
    pub price: i128,       // In stroops
    pub ipfs_hash: String, // Optional IPFS CID
    pub last_updated: u64, // Ledger sequence
}

#[contracterror]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    NotOwner = 3,
    InsufficientFunds = 4,
    InvalidCoordinates = 5,
    PixelNotOwned = 6,
    InvalidPrice = 7,
}
```

#### TypeScript
```typescript
// frontend/src/core/contracts/types.ts

export interface GridConfig {
  width: number;
  height: number;
  default_color: number;
  base_price: bigint;
  admin: string;
}

export interface PixelData {
  owner: string;
  color: number;
  price: bigint;
  ipfs_hash: string;
  last_updated: bigint;
}

export enum ContractError {
  NotInitialized = 1,
  AlreadyInitialized = 2,
  NotOwner = 3,
  InsufficientFunds = 4,
  InvalidCoordinates = 5,
  PixelNotOwned = 6,
  InvalidPrice = 7,
}
```

### Functions

#### initialize
```rust
pub fn initialize(env: Env, admin: Address, config: GridConfig) -> Result<(), Error>
```
```typescript
async function initialize(admin: string, config: GridConfig): Promise<void>
```

#### get_grid_config
```rust
pub fn get_grid_config(env: Env) -> Result<GridConfig, Error>
```
```typescript
async function getGridConfig(): Promise<GridConfig>
```

#### buy_pixel
```rust
pub fn buy_pixel(env: Env, buyer: Address, x: u32, y: u32) -> Result<(), Error>
```
```typescript
async function buyPixel(buyer: string, x: number, y: number): Promise<void>
```
**Notes**:
- Buyer must have sufficient XLM
- Transfers ownership if already owned
- Emits `PixelPurchased` event

#### set_color
```rust
pub fn set_color(env: Env, owner: Address, x: u32, y: u32, color: u32) -> Result<(), Error>
```
```typescript
async function setColor(owner: string, x: number, y: number, color: number): Promise<void>
```
**Notes**:
- Only pixel owner can set color
- Color is 24-bit RGB (0xRRGGBB)
- Emits `ColorChanged` event

#### get_pixel
```rust
pub fn get_pixel(env: Env, x: u32, y: u32) -> Option<PixelData>
```
```typescript
async function getPixel(x: number, y: number): Promise<PixelData | null>
```
**Notes**:
- Returns null for unowned pixels
- Read-only, no transaction needed

#### set_price
```rust
pub fn set_price(env: Env, owner: Address, x: u32, y: u32, price: i128) -> Result<(), Error>
```
```typescript
async function setPrice(owner: string, x: number, y: number, price: bigint): Promise<void>
```

#### set_ipfs_hash
```rust
pub fn set_ipfs_hash(env: Env, owner: Address, x: u32, y: u32, hash: String) -> Result<(), Error>
```
```typescript
async function setIpfsHash(owner: string, x: number, y: number, hash: string): Promise<void>
```

### Events

```rust
// Emitted when pixel is purchased
pub struct PixelPurchased {
    pub buyer: Address,
    pub seller: Option<Address>,
    pub x: u32,
    pub y: u32,
    pub price: i128,
}

// Emitted when color changes
pub struct ColorChanged {
    pub owner: Address,
    pub x: u32,
    pub y: u32,
    pub old_color: u32,
    pub new_color: u32,
}
```

---

## Rental Contract: pixel-grid-rental

### Contract ID (Testnet)
```
CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG
```

### Data Structures

#### Rust
```rust
#[contracttype]
pub struct RentalInfo {
    pub pixel_id: u32,
    pub owner: Address,
    pub renter: Option<Address>,
    pub price_per_day: i128,
    pub start_time: u64,
    pub end_time: u64,
    pub is_active: bool,
}

#[contracterror]
pub enum RentalError {
    PixelNotOwned = 1,
    AlreadyListed = 2,
    NotListed = 3,
    AlreadyRented = 4,
    NotRented = 5,
    RentalExpired = 6,
    InsufficientFunds = 7,
    Unauthorized = 8,
}
```

#### TypeScript
```typescript
export interface RentalInfo {
  pixel_id: number;
  owner: string;
  renter: string | null;
  price_per_day: bigint;
  start_time: bigint;
  end_time: bigint;
  is_active: boolean;
}

export enum RentalError {
  PixelNotOwned = 1,
  AlreadyListed = 2,
  NotListed = 3,
  AlreadyRented = 4,
  NotRented = 5,
  RentalExpired = 6,
  InsufficientFunds = 7,
  Unauthorized = 8,
}
```

### Functions

#### list_for_rent
```rust
pub fn list_for_rent(
    env: Env,
    owner: Address,
    pixel_id: u32,
    price_per_day: i128,
    max_duration: u64
) -> Result<(), RentalError>
```
```typescript
async function listForRent(
  owner: string,
  pixelId: number,
  pricePerDay: bigint,
  maxDuration: bigint
): Promise<void>
```

#### rent
```rust
pub fn rent(
    env: Env,
    renter: Address,
    pixel_id: u32,
    duration_days: u64
) -> Result<(), RentalError>
```
```typescript
async function rent(
  renter: string,
  pixelId: number,
  durationDays: number
): Promise<void>
```

#### end_rental
```rust
pub fn end_rental(env: Env, pixel_id: u32) -> Result<(), RentalError>
```
```typescript
async function endRental(pixelId: number): Promise<void>
```

#### get_rental_info
```rust
pub fn get_rental_info(env: Env, pixel_id: u32) -> Option<RentalInfo>
```
```typescript
async function getRentalInfo(pixelId: number): Promise<RentalInfo | null>
```

---

## Type Conversion Reference

| Rust | TypeScript | Notes |
|------|------------|-------|
| `Address` | `string` | Stellar public key (G...) |
| `String` | `string` | UTF-8 encoded |
| `u32` | `number` | Safe for JS numbers |
| `u64` | `bigint` | Use BigInt for ledger sequences |
| `i128` | `bigint` | Always use BigInt for money |
| `bool` | `boolean` | Direct mapping |
| `Option<T>` | `T \| null` | null for None |
| `Vec<T>` | `T[]` | Array |
| `Map<K,V>` | `Map<K,V>` | ES6 Map |

## Stroops Conversion

```typescript
// Constants
const STROOPS_PER_XLM = 10_000_000n;

// Convert XLM to stroops
function xlmToStroops(xlm: number): bigint {
  return BigInt(Math.floor(xlm * 10_000_000));
}

// Convert stroops to XLM
function stroopsToXlm(stroops: bigint): number {
  return Number(stroops) / 10_000_000;
}

// Format for display
function formatXlm(stroops: bigint): string {
  return `${stroopsToXlm(stroops).toFixed(7)} XLM`;
}
```

## Coordinate Encoding

Pixels are stored with a single u32 ID for efficiency:

```typescript
// Encode x,y to pixel ID
function encodePixelId(x: number, y: number, width: number): number {
  return y * width + x;
}

// Decode pixel ID to x,y
function decodePixelId(id: number, width: number): { x: number; y: number } {
  return {
    x: id % width,
    y: Math.floor(id / width)
  };
}
```

## Error Handling

```typescript
import { ContractError, RentalError } from './types';

function handleContractError(code: number): string {
  switch (code) {
    case ContractError.NotOwner:
      return 'You do not own this pixel';
    case ContractError.InsufficientFunds:
      return 'Insufficient XLM balance';
    case ContractError.InvalidCoordinates:
      return 'Invalid pixel coordinates';
    // ... handle all error codes
    default:
      return `Unknown error: ${code}`;
  }
}
```
