// =============================================================================
// Horizon Service - Account balance and info from Stellar Horizon API
// =============================================================================

import { env } from '../config/env';
import { STROOPS_PER_XLM } from '../config/constants';

export interface AccountBalance {
  xlm: bigint;
  xlmFormatted: string;
  isActive: boolean;
}

class HorizonService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = env.STELLAR_HORIZON_URL;
  }

  /**
   * Get account balance from Horizon
   */
  async getAccountBalance(address: string): Promise<AccountBalance | null> {
    try {
      const response = await fetch(`${this.baseUrl}/accounts/${address}`, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (response.status === 404) {
        // Account not funded yet
        return {
          xlm: 0n,
          xlmFormatted: '0.00',
          isActive: false,
        };
      }

      if (!response.ok) {
        console.error('Horizon error:', response.status, response.statusText);
        return null;
      }

      const data = await response.json();
      const nativeBalance = data.balances?.find(
        (b: { asset_type: string }) => b.asset_type === 'native'
      );

      if (!nativeBalance) {
        return {
          xlm: 0n,
          xlmFormatted: '0.00',
          isActive: true,
        };
      }

      // Convert balance string to bigint (stroops)
      const balanceFloat = parseFloat(nativeBalance.balance);
      const balanceStroops = BigInt(Math.floor(balanceFloat * Number(STROOPS_PER_XLM)));

      return {
        xlm: balanceStroops,
        xlmFormatted: balanceFloat.toFixed(2),
        isActive: true,
      };
    } catch (error) {
      console.error('Failed to fetch account balance:', error);
      return null;
    }
  }

  /**
   * Check if account has enough balance for a transaction
   * Includes buffer for transaction fees
   */
  async hasEnoughBalance(address: string, requiredXLM: number): Promise<boolean> {
    const balance = await this.getAccountBalance(address);
    if (!balance || !balance.isActive) {
      return false;
    }

    // Add buffer for transaction fee (~0.1 XLM for complex ops)
    const requiredWithBuffer = requiredXLM + 0.5;
    const requiredStroops = BigInt(Math.floor(requiredWithBuffer * Number(STROOPS_PER_XLM)));

    return balance.xlm >= requiredStroops;
  }
}

export const horizonService = new HorizonService();
