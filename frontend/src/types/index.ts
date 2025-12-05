// Tipos para Astro Wall

export interface Pixel {
  x: number;
  y: number;
  color: number;
  owner: string | null;
  lastModified: number;
  isMerged: boolean;
  imageHash: string | null;
  linkUrl: string | null;
}

export interface GridConfig {
  width: number;
  height: number;
  basePrice: bigint;
  updateFee: bigint;
}

export interface WalletState {
  connected: boolean;
  address: string | null;
  network: string | null;
}

export interface CanvasState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  selectedPixel: { x: number; y: number } | null;
}

export interface RentalInfo {
  renter: string;
  owner: string;
  expires: number;
  amountPaid: bigint;
}

export interface RentalListing {
  owner: string;
  pricePerDay: bigint;
  minDuration: number;
  maxDuration: number;
  active: boolean;
}
