// =============================================================================
// Soroban Contract Types
// These types map directly to the Rust structs in the smart contracts
// =============================================================================

// =============================================================================
// Raw Soroban Types (as returned from contract)
// =============================================================================

/** Pixel data as stored on-chain */
export interface SorobanPixel {
  color: number; // u32
  owner: string; // Address as string
  last_modified: bigint; // u64 timestamp
  is_merged: boolean;
  image_hash: Uint8Array | null; // BytesN<32>
  link_url: string; // Symbol
}

/** Grid configuration from contract */
export interface SorobanGridConfig {
  width: number; // u32
  height: number; // u32
  base_price: bigint; // i128 in stroops
  update_fee: bigint; // i128 in stroops
  admin: string; // Address
  treasury: string; // Address - receives 3% fees
  native_token: string; // Address - XLM SAC address
  rental_contract: string | null; // Option<Address>
  paused: boolean;
  total_fees_collected: bigint; // i128 - total protocol fees
  total_sales_volume: bigint; // i128 - total sales volume
}

/** Marketplace listing for secondary sales */
export interface SorobanSaleListing {
  seller: string; // Address
  price: bigint; // i128 in stroops
  listed_at: bigint; // u64 timestamp
}

/** Merge info for combined pixels */
export interface SorobanMergeInfo {
  parent_x: number; // u32
  parent_y: number; // u32
  width: number; // u32
  height: number; // u32
  image_hash: Uint8Array; // BytesN<32>
}

/** Rental listing from rental contract */
export interface SorobanRentalListing {
  owner: string; // Address
  price_per_day: bigint; // i128
  min_duration: bigint; // u64
  max_duration: bigint; // u64
  active: boolean;
}

/** Active rental info */
export interface SorobanRentalInfo {
  renter: string; // Address
  owner: string; // Address
  expires: bigint; // u64 timestamp
  amount_paid: bigint; // i128
  disputed: boolean;
}

/** Rental contract config */
export interface SorobanRentalConfig {
  admin: string;
  pixel_grid_contract: string;
  treasury: string; // Address - receives 3% fees
  native_token: string; // Address - XLM SAC
  security_deposit_bps: number; // u32
  paused: boolean;
  total_fees_collected: bigint; // i128
  total_rental_volume: bigint; // i128
}

// Protocol fee is constant at 3% (300 basis points)
export const PROTOCOL_FEE_BPS = 300;
export const BPS_DIVISOR = 10_000;

// =============================================================================
// Frontend-Friendly Types (converted for UI)
// =============================================================================

/** Pixel with coordinates and UI-friendly formats */
export interface Pixel {
  x: number;
  y: number;
  color: number;
  owner: string | null;
  lastModified: Date;
  isMerged: boolean;
  imageHash: string | null; // Hex string
  linkUrl: string | null;
}

/** Grid configuration for UI */
export interface GridConfig {
  width: number;
  height: number;
  basePriceXLM: number;
  updateFeeXLM: number;
  admin: string;
  treasury: string;
  nativeToken: string;
  rentalContract: string | null;
  paused: boolean;
  totalFeesXLM: number;
  totalVolumeXLM: number;
}

/** Marketplace sale listing for UI */
export interface SaleListing {
  pixelId: number;
  x: number;
  y: number;
  seller: string;
  priceXLM: number;
  listedAt: Date;
}

/** Price zone information */
export type PriceZone = 'premium' | 'standard' | 'exterior';

export interface PixelPrice {
  zone: PriceZone;
  priceXLM: number;
  priceStroops: bigint;
  multiplier: number;
}

/** Rental listing for UI */
export interface RentalListing {
  owner: string;
  pricePerDayXLM: number;
  minDurationDays: number;
  maxDurationDays: number;
  active: boolean;
}

/** Active rental for UI */
export interface RentalInfo {
  renter: string;
  owner: string;
  expiresAt: Date;
  amountPaidXLM: number;
  disputed: boolean;
  daysRemaining: number;
}

// =============================================================================
// Transaction Types
// =============================================================================

export type TransactionType =
  | 'buy_pixel'
  | 'buy_area'
  | 'set_color'
  | 'set_image'
  | 'set_area_image'
  | 'merge_pixels'
  | 'list_for_rent'
  | 'unlist'
  | 'rent'
  | 'finalize_rental'
  | 'dispute'
  // Marketplace operations
  | 'list_for_sale'
  | 'cancel_listing'
  | 'buy_listed';

export type TransactionStatus =
  | 'pending'
  | 'signing'
  | 'submitting'
  | 'confirming'
  | 'success'
  | 'error';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  txHash?: string;
  error?: string;
  createdAt: Date;
  completedAt?: Date;
  data?: Record<string, unknown>;
}

// =============================================================================
// Wallet Types
// =============================================================================

export type WalletStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface WalletState {
  status: WalletStatus;
  address: string | null;
  network: 'testnet' | 'mainnet' | null;
  freighterInstalled: boolean | null;
  error: string | null;
}

// =============================================================================
// Canvas Types
// =============================================================================

export interface CanvasViewport {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface CanvasState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  isDragging: boolean;
}

export interface SelectedPixel {
  x: number;
  y: number;
}

// =============================================================================
// Area Selection Types
// =============================================================================

/** Selection mode for canvas interaction */
export type SelectionMode = 'single' | 'area';

/** Area selection bounds (rectangular) */
export interface AreaSelection {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

/** Normalized area bounds (start always <= end) */
export interface NormalizedArea {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  pixelCount: number;
}

/** Area price calculation result */
export interface AreaPrice {
  totalPriceXLM: number;
  totalPriceStroops: bigint;
  pixelCount: number;
  availableCount: number;
  ownedCount: number;
  priceBreakdown: {
    zone: PriceZone;
    count: number;
    priceXLM: number;
  }[];
}
