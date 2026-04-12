// =============================================================================
// Soroban Service - Base layer for all contract interactions
// =============================================================================

import {
  Contract,
  rpc,
  TransactionBuilder,
  xdr,
  scValToNative,
  nativeToScVal,
  Address,
  Account,
} from '@stellar/stellar-sdk';
import { getWalletKit } from '../config/wallet-kit';
import { env } from '../config/env';
import { getNetworkConfig } from '../config/networks';
import { DEFAULT_TX_FEE, TX_TIMEOUT_SECONDS } from '../config/constants';

// Type for transaction signing function
export type SignTransactionFn = (xdr: string) => Promise<string>;

// =============================================================================
// Types
// =============================================================================

export interface TransactionResult<T = unknown> {
  success: boolean;
  txHash?: string;
  result?: T;
  error?: string;
}

export interface SimulationResult<T = unknown> {
  success: boolean;
  result?: T;
  cost?: {
    cpuInsns: number;
    memBytes: number;
  };
  error?: string;
}

// =============================================================================
// Retry Configuration
// =============================================================================

const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  // Error patterns that indicate rate limiting or transient failures
  retryableErrors: [
    'rate limit',
    'too many requests',
    '429',
    'timeout',
    'ETIMEDOUT',
    'ECONNRESET',
    'network error',
    'failed to fetch',
  ],
};

/**
 * Check if an error is retryable (rate limit or transient network error)
 */
function isRetryableError(error: unknown): boolean {
  const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return RETRY_CONFIG.retryableErrors.some((pattern) => errorMessage.includes(pattern));
}

/**
 * Calculate delay with exponential backoff and jitter
 */
function getBackoffDelay(attempt: number): number {
  const delay = Math.min(
    RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt),
    RETRY_CONFIG.maxDelayMs
  );
  // Add 10-30% jitter to prevent thundering herd
  const jitter = delay * (0.1 + Math.random() * 0.2);
  return delay + jitter;
}

// =============================================================================
// Soroban Service Class
// =============================================================================

class SorobanServiceClass {
  private rpcServer: rpc.Server;
  private networkConfig: ReturnType<typeof getNetworkConfig>;

  // Cache for simulation results (read-only calls)
  private responseCache = new Map<string, { data: unknown; expiry: number }>();
  private readonly CACHE_TTL_MS = 30000; // 30 seconds cache

  // Pending requests deduplication (prevents duplicate simultaneous calls)
  private pendingRequests = new Map<string, Promise<SimulationResult<unknown>>>();

  constructor() {
    this.networkConfig = getNetworkConfig(env.STELLAR_NETWORK);
    this.rpcServer = new rpc.Server(this.networkConfig.rpcUrl);
  }

  /**
   * Execute an async operation with retry and exponential backoff
   */
  private async withRetry<T>(
    operation: () => Promise<T>,
    context: string
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;

        if (attempt < RETRY_CONFIG.maxRetries && isRetryableError(error)) {
          const delay = getBackoffDelay(attempt);
          console.warn(
            `[Soroban] ${context} failed (attempt ${attempt + 1}/${RETRY_CONFIG.maxRetries + 1}), ` +
            `retrying in ${Math.round(delay)}ms:`,
            error instanceof Error ? error.message : error
          );
          await this.sleep(delay);
        } else {
          // Non-retryable error or max retries reached
          throw error;
        }
      }
    }

    throw lastError;
  }

  /**
   * Clear the simulation cache
   */
  clearCache(): void {
    this.responseCache.clear();
  }

  /**
   * Get cache key for a simulation call
   */
  private getCacheKey(contractId: string, method: string, args: xdr.ScVal[]): string {
    const argsHash = args.map(a => a.toXDR('base64')).join(':');
    return `${contractId}:${method}:${argsHash}`;
  }

  /**
   * Get RPC server instance
   */
  getRpc(): rpc.Server {
    return this.rpcServer;
  }

  /**
   * Get network configuration
   */
  getNetworkConfig() {
    return this.networkConfig;
  }

  /**
   * Create a contract client
   */
  getContract(contractId: string): Contract {
    return new Contract(contractId);
  }

  /**
   * Get account from RPC with retry
   */
  async getAccount(address: string): Promise<Account> {
    return this.withRetry(
      () => this.rpcServer.getAccount(address),
      `getAccount(${address.slice(0, 8)}...)`
    );
  }

  /**
   * Simulate a contract call (read-only, no signing required)
   * Includes caching and request deduplication for performance
   */
  async simulateCall<T>(
    contractId: string,
    method: string,
    args: xdr.ScVal[] = [],
    sourceAccount?: string,
    options: { skipCache?: boolean } = {}
  ): Promise<SimulationResult<T>> {
    const cacheKey = this.getCacheKey(contractId, method, args);

    // Check cache first (unless skipCache is true)
    if (!options.skipCache) {
      const cached = this.responseCache.get(cacheKey);
      if (cached && Date.now() < cached.expiry) {
        return { success: true, result: cached.data as T };
      }
    }

    // Check for pending duplicate request
    const pending = this.pendingRequests.get(cacheKey);
    if (pending) {
      return pending as Promise<SimulationResult<T>>;
    }

    // Create the actual request
    const requestPromise = this._doSimulateCall<T>(contractId, method, args, sourceAccount, cacheKey);

    // Store as pending to deduplicate concurrent calls
    this.pendingRequests.set(cacheKey, requestPromise as Promise<SimulationResult<unknown>>);

    try {
      return await requestPromise;
    } finally {
      this.pendingRequests.delete(cacheKey);
    }
  }

  /**
   * Internal simulation implementation
   */
  private async _doSimulateCall<T>(
    contractId: string,
    method: string,
    args: xdr.ScVal[],
    sourceAccount: string | undefined,
    cacheKey: string
  ): Promise<SimulationResult<T>> {
    try {
      const contract = this.getContract(contractId);

      // Use a dummy source for simulations if not provided
      const source = sourceAccount || 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

      // Create a dummy account for simulation
      const account = new Account(source, '0');

      const tx = new TransactionBuilder(account, {
        fee: DEFAULT_TX_FEE,
        networkPassphrase: this.networkConfig.networkPassphrase,
      })
        .addOperation(contract.call(method, ...args))
        .setTimeout(TX_TIMEOUT_SECONDS)
        .build();

      const simulation = await this.withRetry(
        () => this.rpcServer.simulateTransaction(tx),
        `simulateTransaction(${method})`
      );

      if (rpc.Api.isSimulationError(simulation)) {
        // simulation.error can be string or object - ensure we have a readable string
        const errorMessage = typeof simulation.error === 'string'
          ? simulation.error
          : JSON.stringify(simulation.error);
        return { success: false, error: errorMessage };
      }

      if (rpc.Api.isSimulationSuccess(simulation)) {
        const result = simulation.result?.retval;
        // Cost info may not always be available in all response types
        const simAny = simulation as { cost?: { cpuInsns: string; memBytes: string } };
        const cost = simAny.cost
          ? {
              cpuInsns: Number(simAny.cost.cpuInsns),
              memBytes: Number(simAny.cost.memBytes),
            }
          : undefined;

        const nativeResult = result ? (scValToNative(result) as T) : undefined;

        // Cache successful results
        if (nativeResult !== undefined) {
          this.responseCache.set(cacheKey, {
            data: nativeResult,
            expiry: Date.now() + this.CACHE_TTL_MS,
          });
        }

        return {
          success: true,
          result: nativeResult,
          cost,
        };
      }

      return { success: false, error: 'Unknown simulation result' };
    } catch (error) {
      console.error('Simulation error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Simulation failed',
      };
    }
  }

  /**
   * Execute a transaction signed with the connected wallet
   * Uses Stellar Wallet Kit for multi-wallet support
   */
  async executeTransaction<T>(
    contractId: string,
    method: string,
    args: xdr.ScVal[],
    sourceAccount: string
  ): Promise<TransactionResult<T>> {
    try {
      const contract = this.getContract(contractId);
      const account = await this.getAccount(sourceAccount);

      // Build transaction
      let tx = new TransactionBuilder(account, {
        fee: DEFAULT_TX_FEE,
        networkPassphrase: this.networkConfig.networkPassphrase,
      })
        .addOperation(contract.call(method, ...args))
        .setTimeout(TX_TIMEOUT_SECONDS)
        .build();

      // Simulate to get footprint and auth (with retry for rate limits)
      const simulation = await this.withRetry(
        () => this.rpcServer.simulateTransaction(tx),
        `simulateTransaction(${method})`
      );

      if (rpc.Api.isSimulationError(simulation)) {
        // simulation.error can be string or object - ensure we have a readable string
        const errorMessage = typeof simulation.error === 'string'
          ? simulation.error
          : JSON.stringify(simulation.error);
        return { success: false, error: errorMessage };
      }

      // Prepare transaction with footprint
      tx = rpc.assembleTransaction(tx, simulation).build();

      // Sign with Stellar Wallet Kit (supports multiple wallets)
      const kit = getWalletKit();
      const { signedTxXdr } = await kit.signTransaction(tx.toXDR(), {
        networkPassphrase: this.networkConfig.networkPassphrase,
        address: sourceAccount,
      });

      if (!signedTxXdr) {
        return { success: false, error: 'No signed transaction returned' };
      }

      // Parse signed transaction
      const signedTx = TransactionBuilder.fromXDR(
        signedTxXdr,
        this.networkConfig.networkPassphrase
      );

      // Submit transaction (with retry for rate limits)
      const sendResponse = await this.withRetry(
        () => this.rpcServer.sendTransaction(signedTx),
        'sendTransaction'
      );

      if (sendResponse.status === 'ERROR') {
        // Try to extract meaningful error from the response
        let errorMessage = 'Transaction submission failed';
        if (sendResponse.errorResult) {
          try {
            // Try to get the result code from XDR
            const resultXdr = sendResponse.errorResult;
            // Common error codes
            const resultCode = resultXdr.result().switch().value;
            switch (resultCode) {
              case -1: errorMessage = 'Transaction failed: Fee too low'; break;
              case -2: errorMessage = 'Transaction failed: Source account not found'; break;
              case -3: errorMessage = 'Transaction failed: Bad sequence number'; break;
              case -4: errorMessage = 'Transaction failed: Malformed operation'; break;
              case -5: errorMessage = 'Transaction failed: Insufficient balance'; break;
              case -6: errorMessage = 'Transaction failed: Account not found'; break;
              case -7: errorMessage = 'Transaction failed: Insufficient fee'; break;
              case -8: errorMessage = 'Transaction failed: Bad auth extra'; break;
              case -9: errorMessage = 'Transaction failed: Internal error'; break;
              case -10: errorMessage = 'Transaction failed: Not supported'; break;
              case -11: errorMessage = 'Transaction failed: Fee bump inner failed'; break;
              case -12: errorMessage = 'Transaction failed: Bad sponsorship'; break;
              case -13: errorMessage = 'Transaction failed: Bad min seq age'; break;
              case -14: errorMessage = 'Transaction failed: Bad min seq ledger gap'; break;
              case -15: errorMessage = 'Transaction failed: Bad min seq num'; break;
              case -16: errorMessage = 'Transaction failed: Malformed transaction'; break;
              case -17: errorMessage = 'Transaction failed: Soroban resource limits exceeded'; break;
              default: errorMessage = `Transaction failed with code ${resultCode}`;
            }
          } catch {
            // If we can't parse the XDR, just show a generic message
            errorMessage = 'Transaction rejected by network';
          }
        }
        return { success: false, error: errorMessage };
      }

      // Wait for confirmation
      const result = await this.waitForTransaction(sendResponse.hash);

      // Clear cache after successful transaction to avoid stale data
      if (result.success) {
        this.clearCache();
      }

      return {
        success: result.success,
        txHash: sendResponse.hash,
        result: result.returnValue as T,
        error: result.error,
      };
    } catch (error) {
      console.error('Transaction error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Transaction failed',
      };
    }
  }

  /**
   * Wait for a transaction to be confirmed
   */
  private async waitForTransaction(
    hash: string,
    maxAttempts = 30
  ): Promise<{ success: boolean; returnValue?: unknown; error?: string }> {
    let attempts = 0;

    while (attempts < maxAttempts) {
      try {
        const response = await this.rpcServer.getTransaction(hash);

        if (response.status === 'SUCCESS') {
          return {
            success: true,
            returnValue: response.returnValue
              ? scValToNative(response.returnValue)
              : undefined,
          };
        }

        if (response.status === 'FAILED') {
          return {
            success: false,
            error: 'Transaction failed on chain',
          };
        }

        // NOT_FOUND - keep waiting
        await this.sleep(1000);
        attempts++;
      } catch (error) {
        // Log error but continue polling - could be transient network issue
        console.warn(`[Soroban] Transaction check attempt ${attempts + 1} failed:`, error);
        await this.sleep(1000);
        attempts++;
      }
    }

    return { success: false, error: 'Transaction confirmation timeout' };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ===========================================================================
  // Static Helpers for creating ScVal
  // ===========================================================================

  static toAddress(address: string): xdr.ScVal {
    return new Address(address).toScVal();
  }

  static toU32(value: number): xdr.ScVal {
    return nativeToScVal(value, { type: 'u32' });
  }

  static toU64(value: bigint): xdr.ScVal {
    return nativeToScVal(value, { type: 'u64' });
  }

  static toI128(value: bigint): xdr.ScVal {
    return nativeToScVal(value, { type: 'i128' });
  }

  static toSymbol(value: string): xdr.ScVal {
    return nativeToScVal(value, { type: 'symbol' });
  }

  static toBytes(value: Uint8Array): xdr.ScVal {
    return xdr.ScVal.scvBytes(Buffer.from(value));
  }

  static toBool(value: boolean): xdr.ScVal {
    return nativeToScVal(value, { type: 'bool' });
  }

  static toVoid(): xdr.ScVal {
    return xdr.ScVal.scvVoid();
  }

  static toOption<T>(value: T | null, converter: (v: T) => xdr.ScVal): xdr.ScVal {
    if (value === null) {
      return xdr.ScVal.scvVoid();
    }
    return converter(value);
  }
}

// Export singleton instance
export const sorobanService = new SorobanServiceClass();

// Also export the class for testing
export { SorobanServiceClass };
