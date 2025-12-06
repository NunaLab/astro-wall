// =============================================================================
// Rental Service - Operations for PixelGridRental contract
// =============================================================================

import { sorobanService, SorobanServiceClass, TransactionResult } from './soroban.service';
import { env } from '../config/env';
import { STROOPS_PER_XLM } from '../config/constants';
import type {
  RentalListing,
  RentalInfo,
  SorobanRentalListing,
  SorobanRentalInfo,
  SorobanRentalConfig,
} from '../contracts/types';

const CONTRACT_ID = env.PIXEL_GRID_RENTAL_CONTRACT_ID;
const SECONDS_PER_DAY = 86400;

// =============================================================================
// Helpers
// =============================================================================

const stroopsToXLM = (stroops: bigint): number => {
  return Number(stroops) / Number(STROOPS_PER_XLM);
};

const xlmToStroops = (xlm: number): bigint => {
  return BigInt(Math.floor(xlm * Number(STROOPS_PER_XLM)));
};

const mapRentalListing = (raw: SorobanRentalListing | null): RentalListing | null => {
  if (!raw) return null;

  return {
    owner: raw.owner,
    pricePerDayXLM: stroopsToXLM(raw.price_per_day),
    minDurationDays: Number(raw.min_duration) / SECONDS_PER_DAY,
    maxDurationDays: Number(raw.max_duration) / SECONDS_PER_DAY,
    active: raw.active,
  };
};

const mapRentalInfo = (raw: SorobanRentalInfo | null): RentalInfo | null => {
  if (!raw) return null;

  const expiresAt = new Date(Number(raw.expires) * 1000);
  const now = new Date();
  const msRemaining = expiresAt.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(msRemaining / (SECONDS_PER_DAY * 1000)));

  return {
    renter: raw.renter,
    owner: raw.owner,
    expiresAt,
    amountPaidXLM: stroopsToXLM(raw.amount_paid),
    disputed: raw.disputed,
    daysRemaining,
  };
};

// =============================================================================
// Rental Service Class
// =============================================================================

class RentalServiceClass {
  /**
   * Check if rental feature is enabled
   */
  isEnabled(): boolean {
    return env.ENABLE_RENTAL;
  }

  /**
   * Get rental listing for a pixel
   */
  async getListing(x: number, y: number): Promise<RentalListing | null> {
    if (!this.isEnabled()) return null;

    const result = await sorobanService.simulateCall<SorobanRentalListing | null>(
      CONTRACT_ID,
      'get_listing',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success) {
      console.error(`Failed to get listing (${x}, ${y}):`, result.error);
      return null;
    }

    return mapRentalListing(result.result ?? null);
  }

  /**
   * Get active rental info for a pixel
   */
  async getRentalInfo(x: number, y: number): Promise<RentalInfo | null> {
    if (!this.isEnabled()) return null;

    const result = await sorobanService.simulateCall<SorobanRentalInfo | null>(
      CONTRACT_ID,
      'get_rental_info',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success) {
      return null;
    }

    return mapRentalInfo(result.result ?? null);
  }

  /**
   * Check if a pixel is currently rented
   */
  async isRented(x: number, y: number): Promise<boolean> {
    if (!this.isEnabled()) return false;

    const result = await sorobanService.simulateCall<boolean>(
      CONTRACT_ID,
      'is_rented',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    return result.success && result.result === true;
  }

  /**
   * Get the authorized user (owner or active renter) for a pixel
   */
  async getAuthorizedUser(x: number, y: number): Promise<string | null> {
    if (!this.isEnabled()) return null;

    const result = await sorobanService.simulateCall<string | null>(
      CONTRACT_ID,
      'get_authorized_user',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success) {
      return null;
    }

    return result.result ?? null;
  }

  /**
   * Calculate rental price for a duration
   */
  async calculateRentalPrice(
    x: number,
    y: number,
    durationDays: number
  ): Promise<{ totalXLM: number; pricePerDayXLM: number } | null> {
    if (!this.isEnabled()) return null;

    const durationSeconds = BigInt(Math.floor(durationDays * SECONDS_PER_DAY));

    const result = await sorobanService.simulateCall<bigint | null>(
      CONTRACT_ID,
      'calculate_rental_price',
      [
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toU64(durationSeconds),
      ]
    );

    if (!result.success || result.result === null || result.result === undefined) {
      return null;
    }

    const totalXLM = stroopsToXLM(result.result as bigint);
    const pricePerDayXLM = totalXLM / durationDays;

    return { totalXLM, pricePerDayXLM };
  }

  /**
   * List a pixel for rent
   */
  async listForRent(
    ownerAddress: string,
    x: number,
    y: number,
    pricePerDayXLM: number,
    minDurationDays: number,
    maxDurationDays: number
  ): Promise<TransactionResult> {
    if (!this.isEnabled()) {
      return { success: false, error: 'Rental feature is disabled' };
    }

    const pricePerDay = xlmToStroops(pricePerDayXLM);
    const minDuration = BigInt(Math.floor(minDurationDays * SECONDS_PER_DAY));
    const maxDuration = BigInt(Math.floor(maxDurationDays * SECONDS_PER_DAY));

    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'list_for_rent',
      [
        SorobanServiceClass.toAddress(ownerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toI128(pricePerDay),
        SorobanServiceClass.toU64(minDuration),
        SorobanServiceClass.toU64(maxDuration),
      ],
      ownerAddress
    );
  }

  /**
   * Remove a pixel from rental listing
   */
  async unlist(ownerAddress: string, x: number, y: number): Promise<TransactionResult> {
    if (!this.isEnabled()) {
      return { success: false, error: 'Rental feature is disabled' };
    }

    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'unlist',
      [
        SorobanServiceClass.toAddress(ownerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
      ],
      ownerAddress
    );
  }

  /**
   * Rent a pixel
   */
  async rent(
    renterAddress: string,
    x: number,
    y: number,
    durationDays: number
  ): Promise<TransactionResult> {
    if (!this.isEnabled()) {
      return { success: false, error: 'Rental feature is disabled' };
    }

    const durationSeconds = BigInt(Math.floor(durationDays * SECONDS_PER_DAY));

    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'rent',
      [
        SorobanServiceClass.toAddress(renterAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toU64(durationSeconds),
      ],
      renterAddress
    );
  }

  /**
   * Finalize an expired rental (cleanup)
   */
  async finalizeRental(x: number, y: number, callerAddress: string): Promise<TransactionResult> {
    if (!this.isEnabled()) {
      return { success: false, error: 'Rental feature is disabled' };
    }

    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'finalize_rental',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)],
      callerAddress
    );
  }

  /**
   * Open a dispute for a rental
   */
  async dispute(disputerAddress: string, x: number, y: number): Promise<TransactionResult> {
    if (!this.isEnabled()) {
      return { success: false, error: 'Rental feature is disabled' };
    }

    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'dispute',
      [
        SorobanServiceClass.toAddress(disputerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
      ],
      disputerAddress
    );
  }

  /**
   * Get rental contract configuration
   * Note: Protocol fee is now constant at 3% (300 bps)
   */
  async getConfig(): Promise<{
    protocolFeeBps: number;
    securityDepositBps: number;
    paused: boolean;
    treasury: string;
    totalFeesCollected: bigint;
    totalRentalVolume: bigint;
  } | null> {
    if (!this.isEnabled()) return null;

    const result = await sorobanService.simulateCall<SorobanRentalConfig>(
      CONTRACT_ID,
      'get_config_info'
    );

    if (!result.success || !result.result) {
      return null;
    }

    return {
      protocolFeeBps: 300, // Constant 3% fee - not configurable
      securityDepositBps: result.result.security_deposit_bps,
      paused: result.result.paused,
      treasury: result.result.treasury,
      totalFeesCollected: result.result.total_fees_collected,
      totalRentalVolume: result.result.total_rental_volume,
    };
  }
}

// Export singleton
export const rentalService = new RentalServiceClass();

// Export class for testing
export { RentalServiceClass };
