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

// =============================================================================
// Validation Types
// =============================================================================

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// =============================================================================
// Validation Helpers
// =============================================================================

function isValidContractId(id: string): boolean {
  // Soroban contract IDs start with 'C' and are 56 characters long (base32)
  return id.startsWith('C') && id.length === 56;
}

function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

// =============================================================================
// Validate Environment
// =============================================================================

export function validateEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Required: Core Contract ID
  if (!env.PIXEL_GRID_CORE_CONTRACT_ID) {
    errors.push('CRITICAL: Missing NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID - app will not function');
  } else if (!isValidContractId(env.PIXEL_GRID_CORE_CONTRACT_ID)) {
    errors.push(`Invalid PIXEL_GRID_CORE_CONTRACT_ID: "${env.PIXEL_GRID_CORE_CONTRACT_ID}" - must be 56 chars starting with C`);
  }

  // Required for rental feature: Rental Contract ID
  if (env.ENABLE_RENTAL) {
    if (!env.PIXEL_GRID_RENTAL_CONTRACT_ID) {
      warnings.push('ENABLE_RENTAL is true but NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID is missing - rental will be disabled');
    } else if (!isValidContractId(env.PIXEL_GRID_RENTAL_CONTRACT_ID)) {
      errors.push(`Invalid PIXEL_GRID_RENTAL_CONTRACT_ID: "${env.PIXEL_GRID_RENTAL_CONTRACT_ID}" - must be 56 chars starting with C`);
    }
  }

  // Validate network
  if (!['testnet', 'mainnet'].includes(env.STELLAR_NETWORK)) {
    errors.push(`Invalid STELLAR_NETWORK: "${env.STELLAR_NETWORK}" - must be "testnet" or "mainnet"`);
  }

  // Validate URLs
  if (!isValidUrl(env.STELLAR_RPC_URL)) {
    errors.push(`Invalid STELLAR_RPC_URL: "${env.STELLAR_RPC_URL}" - must be a valid URL`);
  }

  if (!isValidUrl(env.STELLAR_HORIZON_URL)) {
    errors.push(`Invalid STELLAR_HORIZON_URL: "${env.STELLAR_HORIZON_URL}" - must be a valid URL`);
  }

  // Validate grid dimensions
  if (isNaN(env.GRID_WIDTH) || env.GRID_WIDTH <= 0 || env.GRID_WIDTH > 1000) {
    errors.push(`Invalid GRID_WIDTH: ${env.GRID_WIDTH} - must be between 1 and 1000`);
  }

  if (isNaN(env.GRID_HEIGHT) || env.GRID_HEIGHT <= 0 || env.GRID_HEIGHT > 1000) {
    errors.push(`Invalid GRID_HEIGHT: ${env.GRID_HEIGHT} - must be between 1 and 1000`);
  }

  // Network mismatch warnings
  if (env.STELLAR_NETWORK === 'mainnet') {
    if (env.STELLAR_RPC_URL.includes('testnet')) {
      warnings.push('STELLAR_NETWORK is mainnet but RPC URL contains "testnet" - possible misconfiguration');
    }
    if (env.STELLAR_HORIZON_URL.includes('testnet')) {
      warnings.push('STELLAR_NETWORK is mainnet but Horizon URL contains "testnet" - possible misconfiguration');
    }
  } else if (env.STELLAR_NETWORK === 'testnet') {
    if (!env.STELLAR_RPC_URL.includes('testnet') && !env.STELLAR_RPC_URL.includes('futurenet')) {
      warnings.push('STELLAR_NETWORK is testnet but RPC URL may not be testnet - verify configuration');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// Startup Validation (runs once when module is imported)
// =============================================================================

// Only run in browser environment (not during SSR build)
if (typeof window !== 'undefined') {
  const result = validateEnv();

  // Always show errors
  if (result.errors.length > 0) {
    console.error(
      '%c[ENV] Configuration Errors:',
      'color: #ff4444; font-weight: bold;',
      '\n' + result.errors.map((e) => `  - ${e}`).join('\n')
    );
  }

  // Show warnings in development
  if (result.warnings.length > 0 && process.env.NODE_ENV === 'development') {
    console.warn(
      '%c[ENV] Configuration Warnings:',
      'color: #ffaa00; font-weight: bold;',
      '\n' + result.warnings.map((w) => `  - ${w}`).join('\n')
    );
  }

  // Show success message in development
  if (result.valid && process.env.NODE_ENV === 'development') {
    console.log(
      '%c[ENV] Configuration valid',
      'color: #22c55e; font-weight: bold;',
      `(${env.STELLAR_NETWORK})`
    );
  }
}
