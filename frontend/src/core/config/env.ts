// =============================================================================
// Environment Configuration
// =============================================================================

const getEnvVar = (key: string, defaultValue?: string): string => {
  const value = process.env[key] ?? defaultValue;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

const getOptionalEnvVar = (key: string, defaultValue: string): string => {
  return process.env[key] ?? defaultValue;
};

export const env = {
  // Network Configuration
  STELLAR_NETWORK: getOptionalEnvVar('NEXT_PUBLIC_STELLAR_NETWORK', 'testnet') as 'testnet' | 'mainnet',
  STELLAR_RPC_URL: getOptionalEnvVar(
    'NEXT_PUBLIC_STELLAR_RPC_URL',
    'https://soroban-testnet.stellar.org'
  ),
  STELLAR_HORIZON_URL: getOptionalEnvVar(
    'NEXT_PUBLIC_STELLAR_HORIZON_URL',
    'https://horizon-testnet.stellar.org'
  ),

  // Contract Addresses
  PIXEL_GRID_CORE_CONTRACT_ID: getEnvVar('NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID'),
  PIXEL_GRID_RENTAL_CONTRACT_ID: getEnvVar('NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID'),

  // Grid Configuration
  GRID_WIDTH: parseInt(getOptionalEnvVar('NEXT_PUBLIC_GRID_WIDTH', '200'), 10),
  GRID_HEIGHT: parseInt(getOptionalEnvVar('NEXT_PUBLIC_GRID_HEIGHT', '200'), 10),

  // Feature Flags
  ENABLE_RENTAL: getOptionalEnvVar('NEXT_PUBLIC_ENABLE_RENTAL', 'true') === 'true',
  ENABLE_MERGE: getOptionalEnvVar('NEXT_PUBLIC_ENABLE_MERGE', 'true') === 'true',
} as const;

export type Env = typeof env;

// Validate environment on load
export function validateEnv(): void {
  // Check contract IDs are valid Stellar addresses (start with C)
  if (!env.PIXEL_GRID_CORE_CONTRACT_ID.startsWith('C')) {
    throw new Error('Invalid PIXEL_GRID_CORE_CONTRACT_ID: must be a valid Soroban contract address');
  }
  if (!env.PIXEL_GRID_RENTAL_CONTRACT_ID.startsWith('C')) {
    throw new Error('Invalid PIXEL_GRID_RENTAL_CONTRACT_ID: must be a valid Soroban contract address');
  }

  // Validate network
  if (!['testnet', 'mainnet'].includes(env.STELLAR_NETWORK)) {
    throw new Error('Invalid STELLAR_NETWORK: must be "testnet" or "mainnet"');
  }

  // Validate grid dimensions
  if (env.GRID_WIDTH <= 0 || env.GRID_WIDTH > 1000) {
    throw new Error('Invalid GRID_WIDTH: must be between 1 and 1000');
  }
  if (env.GRID_HEIGHT <= 0 || env.GRID_HEIGHT > 1000) {
    throw new Error('Invalid GRID_HEIGHT: must be between 1 and 1000');
  }
}
