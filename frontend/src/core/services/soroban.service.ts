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
import { signTransaction } from '@stellar/freighter-api';
import { env } from '../config/env';
import { getNetworkConfig } from '../config/networks';
import { DEFAULT_TX_FEE, TX_TIMEOUT_SECONDS } from '../config/constants';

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
// Soroban Service Class
// =============================================================================

class SorobanServiceClass {
  private rpcServer: rpc.Server;
  private networkConfig: ReturnType<typeof getNetworkConfig>;

  constructor() {
    this.networkConfig = getNetworkConfig(env.STELLAR_NETWORK);
    this.rpcServer = new rpc.Server(this.networkConfig.rpcUrl);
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
   * Get account from RPC
   */
  async getAccount(address: string): Promise<Account> {
    return this.rpcServer.getAccount(address);
  }

  /**
   * Simulate a contract call (read-only, no signing required)
   */
  async simulateCall<T>(
    contractId: string,
    method: string,
    args: xdr.ScVal[] = [],
    sourceAccount?: string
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

      const simulation = await this.rpcServer.simulateTransaction(tx);

      if (rpc.Api.isSimulationError(simulation)) {
        return {
          success: false,
          error: simulation.error,
        };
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
        return {
          success: true,
          result: result ? (scValToNative(result) as T) : undefined,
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
   * Execute a transaction signed with Freighter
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

      // Simulate to get footprint and auth
      const simulation = await this.rpcServer.simulateTransaction(tx);

      if (rpc.Api.isSimulationError(simulation)) {
        return { success: false, error: simulation.error };
      }

      // Prepare transaction with footprint
      tx = rpc.assembleTransaction(tx, simulation).build();

      // Sign with Freighter
      const signResult = await signTransaction(tx.toXDR(), {
        networkPassphrase: this.networkConfig.networkPassphrase,
      });

      if (signResult.error) {
        return { success: false, error: signResult.error };
      }

      if (!signResult.signedTxXdr) {
        return { success: false, error: 'No signed transaction returned' };
      }

      // Parse signed transaction
      const signedTx = TransactionBuilder.fromXDR(
        signResult.signedTxXdr,
        this.networkConfig.networkPassphrase
      );

      // Submit transaction
      const sendResponse = await this.rpcServer.sendTransaction(signedTx);

      if (sendResponse.status === 'ERROR') {
        return {
          success: false,
          error: sendResponse.errorResult?.toString() || 'Transaction submission failed',
        };
      }

      // Wait for confirmation
      const result = await this.waitForTransaction(sendResponse.hash);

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
      } catch {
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
