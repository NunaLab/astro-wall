// =============================================================================
// Application Constants
// =============================================================================

// Stellar/Soroban
export const STROOPS_PER_XLM = 10_000_000n;
export const DEFAULT_TX_FEE = '100000'; // 0.01 XLM max fee
export const TX_TIMEOUT_SECONDS = 300; // 5 minutes

// Grid
export const CHUNK_SIZE = 16; // 16x16 pixels per chunk
export const DEFAULT_PIXEL_COLOR = 0x252538; // Slightly lighter dark blue-purple (unowned) - visible on dark background
export const PURCHASED_DEFAULT_COLOR = 0x4a4a6a; // Brighter purple for newly purchased pixels without color
export const PIXEL_SIZE_BASE = 10; // Base pixel size in canvas

// Canvas
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 10;
export const DEFAULT_ZOOM = 1;

// Pricing Zones (distance from center)
export const ZONE_PREMIUM_THRESHOLD = 0.2; // 20% from center = premium (3x)
export const ZONE_STANDARD_THRESHOLD = 0.5; // 50% from center = standard (1.5x)
// > 50% = exterior (1x)

export const ZONE_PREMIUM_MULTIPLIER = 3;
export const ZONE_STANDARD_MULTIPLIER = 1.5;
export const ZONE_EXTERIOR_MULTIPLIER = 1;

// Rental
export const MIN_RENTAL_DURATION_SECONDS = 86400; // 1 day
export const MAX_RENTAL_DURATION_SECONDS = 2592000; // 30 days
export const RENTAL_PROTOCOL_FEE_BPS = 500; // 5%

// UI
export const TOAST_DURATION_MS = 5000;
export const DEBOUNCE_DELAY_MS = 300;

// Colors (predefined palette for pixel picker)
export const COLOR_PALETTE = [
  0xff0000, // Red
  0xff8000, // Orange
  0xffff00, // Yellow
  0x80ff00, // Lime
  0x00ff00, // Green
  0x00ff80, // Mint
  0x00ffff, // Cyan
  0x0080ff, // Sky
  0x0000ff, // Blue
  0x8000ff, // Purple
  0xff00ff, // Magenta
  0xff0080, // Pink
  0xffffff, // White
  0xcccccc, // Light Gray
  0x666666, // Dark Gray
  0x000000, // Black
] as const;
