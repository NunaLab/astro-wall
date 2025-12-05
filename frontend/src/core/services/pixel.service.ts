// =============================================================================
// Pixel Service - Operations for PixelGridCore contract
// =============================================================================

import { sorobanService, SorobanServiceClass, TransactionResult, SimulationResult } from './soroban.service';
import { env } from '../config/env';
import {
  STROOPS_PER_XLM,
  ZONE_PREMIUM_THRESHOLD,
  ZONE_STANDARD_THRESHOLD,
  ZONE_PREMIUM_MULTIPLIER,
  ZONE_STANDARD_MULTIPLIER,
  ZONE_EXTERIOR_MULTIPLIER,
} from '../config/constants';
import type {
  Pixel,
  GridConfig,
  PixelPrice,
  PriceZone,
  SorobanPixel,
  SorobanGridConfig,
} from '../contracts/types';

const CONTRACT_ID = env.PIXEL_GRID_CORE_CONTRACT_ID;

// =============================================================================
// Helpers
// =============================================================================

const stroopsToXLM = (stroops: bigint): number => {
  return Number(stroops) / Number(STROOPS_PER_XLM);
};

const xlmToStroops = (xlm: number): bigint => {
  return BigInt(Math.floor(xlm * Number(STROOPS_PER_XLM)));
};

const bytesToHex = (bytes: Uint8Array | null): string | null => {
  if (!bytes || bytes.length === 0) return null;
  return Buffer.from(bytes).toString('hex');
};

const mapSorobanPixel = (x: number, y: number, raw: SorobanPixel | null): Pixel | null => {
  if (!raw) return null;

  return {
    x,
    y,
    color: raw.color,
    owner: raw.owner || null,
    lastModified: new Date(Number(raw.last_modified) * 1000),
    isMerged: raw.is_merged,
    imageHash: bytesToHex(raw.image_hash),
    linkUrl: raw.link_url || null,
  };
};

const mapGridConfig = (raw: SorobanGridConfig): GridConfig => {
  return {
    width: raw.width,
    height: raw.height,
    basePriceXLM: stroopsToXLM(raw.base_price),
    updateFeeXLM: stroopsToXLM(raw.update_fee),
    admin: raw.admin,
    rentalContract: raw.rental_contract,
    paused: raw.paused,
  };
};

const calculateZone = (x: number, y: number, width: number, height: number): PriceZone => {
  const centerX = width / 2;
  const centerY = height / 2;
  const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY);

  const dx = Math.abs(x - centerX);
  const dy = Math.abs(y - centerY);
  const distance = Math.sqrt(dx * dx + dy * dy);
  const normalizedDistance = distance / maxDistance;

  if (normalizedDistance < ZONE_PREMIUM_THRESHOLD) {
    return 'premium';
  } else if (normalizedDistance < ZONE_STANDARD_THRESHOLD) {
    return 'standard';
  }
  return 'exterior';
};

// =============================================================================
// Pixel Service Class
// =============================================================================

class PixelServiceClass {
  private gridConfigCache: GridConfig | null = null;

  /**
   * Get grid configuration (cached)
   */
  async getGridConfig(forceRefresh = false): Promise<GridConfig | null> {
    if (this.gridConfigCache && !forceRefresh) {
      return this.gridConfigCache;
    }

    const result = await sorobanService.simulateCall<SorobanGridConfig>(
      CONTRACT_ID,
      'get_grid_config'
    );

    if (!result.success || !result.result) {
      console.error('Failed to get grid config:', result.error);
      return null;
    }

    this.gridConfigCache = mapGridConfig(result.result);
    return this.gridConfigCache;
  }

  /**
   * Get a single pixel by coordinates
   */
  async getPixel(x: number, y: number): Promise<Pixel | null> {
    const result = await sorobanService.simulateCall<SorobanPixel | null>(
      CONTRACT_ID,
      'get_pixel',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success) {
      console.error(`Failed to get pixel (${x}, ${y}):`, result.error);
      return null;
    }

    return mapSorobanPixel(x, y, result.result ?? null);
  }

  /**
   * Get the owner of a pixel
   */
  async getOwner(x: number, y: number): Promise<string | null> {
    const result = await sorobanService.simulateCall<string | null>(
      CONTRACT_ID,
      'get_owner',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success) {
      return null;
    }

    return result.result ?? null;
  }

  /**
   * Get the price of a pixel from the contract
   */
  async getPixelPriceFromContract(x: number, y: number): Promise<bigint | null> {
    const result = await sorobanService.simulateCall<bigint>(
      CONTRACT_ID,
      'get_pixel_price',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success || result.result === undefined) {
      return null;
    }

    return result.result;
  }

  /**
   * Calculate pixel price locally (faster, no RPC call)
   */
  async getPixelPrice(x: number, y: number): Promise<PixelPrice | null> {
    const config = await this.getGridConfig();
    if (!config) return null;

    const zone = calculateZone(x, y, config.width, config.height);

    let multiplier: number;
    switch (zone) {
      case 'premium':
        multiplier = ZONE_PREMIUM_MULTIPLIER;
        break;
      case 'standard':
        multiplier = ZONE_STANDARD_MULTIPLIER;
        break;
      default:
        multiplier = ZONE_EXTERIOR_MULTIPLIER;
    }

    const priceXLM = config.basePriceXLM * multiplier;
    const priceStroops = xlmToStroops(priceXLM);

    return {
      zone,
      priceXLM,
      priceStroops,
      multiplier,
    };
  }

  /**
   * Buy a single pixel
   */
  async buyPixel(buyerAddress: string, x: number, y: number): Promise<TransactionResult> {
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'buy_pixel',
      [
        SorobanServiceClass.toAddress(buyerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
      ],
      buyerAddress
    );
  }

  /**
   * Buy an area of pixels
   */
  async buyArea(
    buyerAddress: string,
    startX: number,
    startY: number,
    endX: number,
    endY: number
  ): Promise<TransactionResult> {
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'buy_area',
      [
        SorobanServiceClass.toAddress(buyerAddress),
        SorobanServiceClass.toU32(startX),
        SorobanServiceClass.toU32(startY),
        SorobanServiceClass.toU32(endX),
        SorobanServiceClass.toU32(endY),
      ],
      buyerAddress
    );
  }

  /**
   * Set pixel color
   */
  async setColor(
    callerAddress: string,
    x: number,
    y: number,
    color: number
  ): Promise<TransactionResult> {
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'set_color',
      [
        SorobanServiceClass.toAddress(callerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toU32(color),
      ],
      callerAddress
    );
  }

  /**
   * Set pixel image and link
   */
  async setImage(
    callerAddress: string,
    x: number,
    y: number,
    imageHash: Uint8Array,
    linkUrl: string
  ): Promise<TransactionResult> {
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'set_image',
      [
        SorobanServiceClass.toAddress(callerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toBytes(imageHash),
        SorobanServiceClass.toSymbol(linkUrl),
      ],
      callerAddress
    );
  }

  /**
   * Merge pixels into a single image area
   */
  async mergePixels(
    callerAddress: string,
    startX: number,
    startY: number,
    width: number,
    height: number,
    imageHash: Uint8Array
  ): Promise<TransactionResult> {
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'merge_pixels',
      [
        SorobanServiceClass.toAddress(callerAddress),
        SorobanServiceClass.toU32(startX),
        SorobanServiceClass.toU32(startY),
        SorobanServiceClass.toU32(width),
        SorobanServiceClass.toU32(height),
        SorobanServiceClass.toBytes(imageHash),
      ],
      callerAddress
    );
  }

  /**
   * Load multiple pixels in a range (for canvas rendering)
   * OPTIMIZATION: Only loads pixels when the viewport is small enough
   * to avoid overwhelming RPC with thousands of requests.
   * Returns empty map for large viewports - canvas will use default colors.
   */
  async getPixelsInRange(
    startX: number,
    startY: number,
    endX: number,
    endY: number
  ): Promise<Map<string, Pixel>> {
    const pixels = new Map<string, Pixel>();

    // Calculate viewport size
    const viewportWidth = endX - startX + 1;
    const viewportHeight = endY - startY + 1;
    const totalPixels = viewportWidth * viewportHeight;

    // Only load if viewport is small enough (e.g., zoomed in)
    // This prevents making thousands of RPC calls at low zoom
    const MAX_PIXELS_TO_LOAD = 100;
    if (totalPixels > MAX_PIXELS_TO_LOAD) {
      // Return empty map - canvas will render default colors
      return pixels;
    }

    const promises: Promise<void>[] = [];

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        promises.push(
          this.getPixel(x, y).then((pixel) => {
            if (pixel && pixel.owner) {
              // Only cache pixels that have been purchased
              pixels.set(`${x},${y}`, pixel);
            }
          })
        );
      }
    }

    // Execute all requests in parallel (small viewport)
    await Promise.all(promises);

    return pixels;
  }

  /**
   * Check if user owns a pixel
   */
  async isOwner(address: string, x: number, y: number): Promise<boolean> {
    const owner = await this.getOwner(x, y);
    return owner === address;
  }

  /**
   * Get all pixels owned by an address
   * Note: This is expensive - should be used sparingly
   */
  async getPixelsByOwner(ownerAddress: string): Promise<Pixel[]> {
    // This would need an indexer in production
    // For now, return empty - not implemented on-chain
    console.warn('getPixelsByOwner requires an indexer, returning empty');
    return [];
  }

  /**
   * Clear the grid config cache
   */
  clearCache(): void {
    this.gridConfigCache = null;
  }
}

// Export singleton
export const pixelService = new PixelServiceClass();

// Export class for testing
export { PixelServiceClass };
