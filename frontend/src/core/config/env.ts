// =============================================================================
// Environment Configuration
// Next.js requires direct access to NEXT_PUBLIC_* variables for client-side
// =============================================================================

// Network Configuration
const STELLAR_NETWORK = process.env.NEXT_PUBLIC_STELLAR_NETWORK || 'testnet';
const STELLAR_RPC_URL = process.env.NEXT_PUBLIC_STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org';
const STELLAR_HORIZON_URL = process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org';

// Contract Addresses - Direct access required for Next.js compilation
const PIXEL_GRID_CORE_CONTRACT_ID = process.env.NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID || '';
const PIXEL_GRID_RENTAL_CONTRACT_ID = process.env.NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID || '';

// Grid Configuration
const GRID_WIDTH = parseInt(process.env.NEXT_PUBLIC_GRID_WIDTH || '200', 10);
const GRID_HEIGHT = parseInt(process.env.NEXT_PUBLIC_GRID_HEIGHT || '200', 10);

// Feature Flags
const ENABLE_RENTAL = process.env.NEXT_PUBLIC_ENABLE_RENTAL !== 'false';
const ENABLE_MERGE = process.env.NEXT_PUBLIC_ENABLE_MERGE !== 'false';

export const env = {
  STELLAR_NETWORK: STELLAR_NETWORK as 'testnet' | 'mainnet',
  STELLAR_RPC_URL,
  STELLAR_HORIZON_URL,
  PIXEL_GRID_CORE_CONTRACT_ID,
  PIXEL_GRID_RENTAL_CONTRACT_ID,
  GRID_WIDTH,
  GRID_HEIGHT,
  ENABLE_RENTAL,
  ENABLE_MERGE,
} as const;

export type Env = typeof env;

// Validate environment - call this only on server or when needed
export function validateEnv(): boolean {
  const errors: string[] = [];

  if (!env.PIXEL_GRID_CORE_CONTRACT_ID) {
    errors.push('Missing NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID');
  } else if (!env.PIXEL_GRID_CORE_CONTRACT_ID.startsWith('C')) {
    errors.push('Invalid PIXEL_GRID_CORE_CONTRACT_ID: must be a valid Soroban contract address');
  }

  if (!env.PIXEL_GRID_RENTAL_CONTRACT_ID) {
    errors.push('Missing NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID');
  } else if (!env.PIXEL_GRID_RENTAL_CONTRACT_ID.startsWith('C')) {
    errors.push('Invalid PIXEL_GRID_RENTAL_CONTRACT_ID: must be a valid Soroban contract address');
  }

  if (!['testnet', 'mainnet'].includes(env.STELLAR_NETWORK)) {
    errors.push('Invalid STELLAR_NETWORK: must be "testnet" or "mainnet"');
  }

  if (env.GRID_WIDTH <= 0 || env.GRID_WIDTH > 1000) {
    errors.push('Invalid GRID_WIDTH: must be between 1 and 1000');
  }

  if (env.GRID_HEIGHT <= 0 || env.GRID_HEIGHT > 1000) {
    errors.push('Invalid GRID_HEIGHT: must be between 1 and 1000');
  }

  if (errors.length > 0) {
    console.error('Environment validation errors:', errors);
    return false;
  }

  return true;
}
