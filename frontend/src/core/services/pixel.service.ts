// =============================================================================
// Pixel Service - Operations for PixelGridCore contract
// =============================================================================

import { sorobanService, SorobanServiceClass, TransactionResult } from './soroban.service';
import { env } from '../config/env';
import {
  ZONE_PREMIUM_THRESHOLD,
  ZONE_STANDARD_THRESHOLD,
  ZONE_PREMIUM_MULTIPLIER,
  ZONE_STANDARD_MULTIPLIER,
  ZONE_EXTERIOR_MULTIPLIER,
} from '../config/constants';
import { stroopsToXLM, xlmToStroops } from '@/shared/utils/format';
import type {
  Pixel,
  GridConfig,
  PixelPrice,
  PriceZone,
  SorobanPixel,
  SorobanGridConfig,
  SorobanSaleListing,
  SaleListing,
} from '../contracts/types';
import { PROTOCOL_FEE_BPS, BPS_DIVISOR } from '../contracts/types';

const CONTRACT_ID = env.PIXEL_GRID_CORE_CONTRACT_ID;

// =============================================================================
// Helpers
// =============================================================================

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
    treasury: raw.treasury,
    nativeToken: raw.native_token,
    rentalContract: raw.rental_contract,
    paused: raw.paused,
    totalFeesXLM: stroopsToXLM(raw.total_fees_collected),
    totalVolumeXLM: stroopsToXLM(raw.total_sales_volume),
  };
};

const mapSaleListing = (pixelId: number, raw: SorobanSaleListing): SaleListing => {
  // Calculate x,y from pixel ID (assuming width is known or we use a simple formula)
  // pixelId = y * width + x (typical convention)
  // For now, we'll need width from config - this might need adjustment
  return {
    pixelId,
    x: 0, // Will be set by caller
    y: 0, // Will be set by caller
    seller: raw.seller,
    priceXLM: stroopsToXLM(raw.price),
    listedAt: new Date(Number(raw.listed_at) * 1000),
  };
};

/**
 * Calculate protocol fee (3%) on a transaction
 */
const calculateProtocolFee = (amountStroops: bigint): bigint => {
  return (amountStroops * BigInt(PROTOCOL_FEE_BPS)) / BigInt(BPS_DIVISOR);
};

/**
 * Calculate seller amount after fee (97%)
 */
const calculateSellerAmount = (amountStroops: bigint): bigint => {
  const fee = calculateProtocolFee(amountStroops);
  return amountStroops - fee;
};

/**
 * Calculate zone using Chebyshev distance (max of normalized dx, dy)
 * This creates rectangular zones matching the visual overlay in PixelCanvas
 */
const calculateZone = (x: number, y: number, width: number, height: number): PriceZone => {
  const centerX = width / 2;
  const centerY = height / 2;

  // Normalized distance from center (0 = center, 1 = edge)
  // Using Chebyshev distance (max) for rectangular zones
  const dx = Math.abs(x - centerX) / centerX;
  const dy = Math.abs(y - centerY) / centerY;
  const normalizedDistance = Math.max(dx, dy);

  // Use <= for thresholds to match PixelCanvas behavior
  if (normalizedDistance <= ZONE_PREMIUM_THRESHOLD) {
    return 'premium';
  } else if (normalizedDistance <= ZONE_STANDARD_THRESHOLD) {
    return 'standard';
  }
  return 'exterior';
};

// =============================================================================
// Pixel Service Class
// =============================================================================

// Cache TTL: 5 minutes (grid config rarely changes)
const GRID_CONFIG_CACHE_TTL_MS = 5 * 60 * 1000;

class PixelServiceClass {
  private gridConfigCache: GridConfig | null = null;
  private gridConfigCacheTimestamp: number = 0;

  /**
   * Check if the grid config cache is still valid
   */
  private isCacheValid(): boolean {
    if (!this.gridConfigCache) return false;
    const elapsed = Date.now() - this.gridConfigCacheTimestamp;
    return elapsed < GRID_CONFIG_CACHE_TTL_MS;
  }

  /**
   * Get grid configuration (cached with TTL)
   * Returns fallback IMMEDIATELY, then tries RPC in background
   */
  async getGridConfig(forceRefresh = false): Promise<GridConfig | null> {
    // Return cached immediately if valid and not forcing refresh
    if (this.isCacheValid() && !forceRefresh) {
      return this.gridConfigCache;
    }

    // Helper function to create fallback config
    const createFallbackConfig = (): GridConfig => {
      return {
        width: env.GRID_WIDTH || 200,
        height: env.GRID_HEIGHT || 200,
        basePriceXLM: 0.5,
        updateFeeXLM: 0.05,
        admin: '',
        treasury: '',
        nativeToken: '',
        rentalContract: env.PIXEL_GRID_RENTAL_CONTRACT_ID || '',
        paused: false,
        totalFeesXLM: 0,
        totalVolumeXLM: 0,
      };
    };

    // ALWAYS return fallback immediately for fast UI
    if (!this.gridConfigCache) {
      this.gridConfigCache = createFallbackConfig();
    }

    // If no contract ID, just use fallback
    if (!CONTRACT_ID) {
      return this.gridConfigCache;
    }

    // Try RPC with SHORT timeout (1.5s) - non-blocking
    try {
      const timeoutPromise = new Promise<null>((_, reject) => {
        setTimeout(() => reject(new Error('RPC timeout')), 1500);
      });

      const rpcPromise = sorobanService.simulateCall<SorobanGridConfig>(
        CONTRACT_ID,
        'get_grid_config'
      );

      const result = await Promise.race([rpcPromise, timeoutPromise]);

      if (result && result.success && result.result) {
        // Upgrade to real config and update timestamp
        this.gridConfigCache = mapGridConfig(result.result);
        this.gridConfigCacheTimestamp = Date.now();
      }
    } catch {
      // Fallback already set, still update timestamp to avoid hammering RPC
      this.gridConfigCacheTimestamp = Date.now();
    }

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
      // Only log errors for actual failures, not "pixel not found"
      if (result.error && !result.error.includes('not found')) {
        console.error(`[Pixel] RPC error at (${x}, ${y}):`, result.error);
      }
      return null;
    }

    const pixel = mapSorobanPixel(x, y, result.result ?? null);

    // Debug: Log when we get a purchased pixel
    if (pixel && pixel.owner) {
      console.debug(`[Pixel] Contract returned pixel at (${x},${y}):`, {
        color: `0x${pixel.color.toString(16)}`,
        owner: pixel.owner.slice(0, 12) + '...',
        lastModified: pixel.lastModified,
      });
    }

    return pixel;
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
   * Calculate pixel price locally - SYNCHRONOUS (just math, no RPC)
   * Uses cached grid config for instant calculation
   */
  getPixelPrice(x: number, y: number): PixelPrice | null {
    // Use cached config (should always be available after initial load)
    const config = this.gridConfigCache;
    if (!config) {
      // Fallback if config not yet loaded
      return {
        zone: 'exterior' as PriceZone,
        priceXLM: 0.5,
        priceStroops: BigInt(5000000),
        multiplier: ZONE_EXTERIOR_MULTIPLIER,
      };
    }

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
   * Buy an area of pixels (single transaction)
   * WARNING: Large areas may exceed Soroban budget limits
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
   * Maximum pixels per transaction to avoid Soroban budget limits
   * OPTIMIZED CONTRACT: Single loop + no chunk updates = ~70 pixels is safe
   * Contract enforces this limit with assert
   */
  static readonly MAX_PIXELS_PER_TX = 70;

  /**
   * Buy an area of pixels in batches (for large areas)
   * Splits the area into smaller chunks to avoid Soroban budget limits
   * Returns after ALL batches complete (or first failure)
   */
  async buyAreaBatched(
    buyerAddress: string,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    onProgress?: (completed: number, total: number, currentBatch: { startX: number; startY: number; endX: number; endY: number }) => void
  ): Promise<{ success: boolean; completedPixels: number; totalPixels: number; error?: string; txHashes: string[] }> {
    const width = endX - startX + 1;
    const height = endY - startY + 1;
    const totalPixels = width * height;
    const txHashes: string[] = [];

    // If small enough, do single transaction
    if (totalPixels <= PixelServiceClass.MAX_PIXELS_PER_TX) {
      const result = await this.buyArea(buyerAddress, startX, startY, endX, endY);
      return {
        success: result.success,
        completedPixels: result.success ? totalPixels : 0,
        totalPixels,
        error: result.error,
        txHashes: result.txHash ? [result.txHash] : [],
      };
    }

    // Calculate batch dimensions - optimized contract supports ~70 pixels
    // Use 7x10 batches (70 pixels) for efficiency
    const batchWidth = Math.min(width, 7);
    const batchHeight = Math.min(height, 10);

    let completedPixels = 0;
    let batchNum = 0;

    // Process batches row by row
    for (let batchStartY = startY; batchStartY <= endY; batchStartY += batchHeight) {
      const batchEndY = Math.min(batchStartY + batchHeight - 1, endY);

      for (let batchStartX = startX; batchStartX <= endX; batchStartX += batchWidth) {
        const batchEndX = Math.min(batchStartX + batchWidth - 1, endX);
        const batchPixels = (batchEndX - batchStartX + 1) * (batchEndY - batchStartY + 1);

        batchNum++;
        onProgress?.(completedPixels, totalPixels, {
          startX: batchStartX,
          startY: batchStartY,
          endX: batchEndX,
          endY: batchEndY,
        });

        const result = await this.buyArea(buyerAddress, batchStartX, batchStartY, batchEndX, batchEndY);

        if (!result.success) {
          return {
            success: false,
            completedPixels,
            totalPixels,
            error: `Batch ${batchNum} failed: ${result.error}`,
            txHashes,
          };
        }

        if (result.txHash) {
          txHashes.push(result.txHash);
        }
        completedPixels += batchPixels;
      }
    }

    return {
      success: true,
      completedPixels,
      totalPixels,
      txHashes,
    };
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
   * SMART LOADING: Uses different strategies based on viewport size
   * - Small viewports (<= 500 px): Load all pixels in parallel
   * - Medium viewports (501-2500 px): Load in batches with delay
   * - Large viewports (> 2500 px): Skip loading, show default colors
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

    // Strategy thresholds - Progressive loading for scalability
    const SMALL_VIEWPORT_LIMIT = 2000;     // Load all immediately
    const MEDIUM_VIEWPORT_LIMIT = 10000;   // Load in batches
    const LARGE_VIEWPORT_LIMIT = 50000;    // Load in larger batches with more delay
    const BATCH_SIZE = 100;                // Pixels per batch for medium viewport
    const LARGE_BATCH_SIZE = 200;          // Larger batches for large viewport
    const BATCH_DELAY_MS = 30;             // Delay between batches
    const LARGE_BATCH_DELAY_MS = 50;       // Longer delay for large viewports

    // Large viewport: Still load but with larger batches and more delay
    // This prevents "pixels disappearing" when zoomed out
    if (totalPixels > LARGE_VIEWPORT_LIMIT) {
      console.log(`Very large viewport (${totalPixels} pixels). Loading in large batches...`);
      // Use large batched loading strategy below
    } else if (totalPixels > MEDIUM_VIEWPORT_LIMIT) {
      console.log(`Large viewport (${totalPixels} pixels). Loading in batches...`);
      // Falls through to batched loading below
    }

    // Small viewport: Load with limited concurrency (max 50 parallel requests)
    if (totalPixels <= SMALL_VIEWPORT_LIMIT) {
      const MAX_CONCURRENT = 50; // Limit concurrent RPC calls
      const allCoords: Array<{ x: number; y: number }> = [];

      for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
          allCoords.push({ x, y });
        }
      }

      // Process in chunks with limited concurrency
      for (let i = 0; i < allCoords.length; i += MAX_CONCURRENT) {
        const chunk = allCoords.slice(i, i + MAX_CONCURRENT);
        const chunkPromises = chunk.map(({ x, y }) =>
          this.getPixel(x, y).then((pixel) => {
            if (pixel) {
              pixels.set(`${x},${y}`, pixel);
            }
          })
        );
        await Promise.all(chunkPromises);
      }

      return pixels;
    }

    // Medium and Large viewport: Load in batches to avoid rate limiting
    const allCoords: Array<{ x: number; y: number }> = [];
    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        allCoords.push({ x, y });
      }
    }

    // Choose batch size and delay based on viewport size
    const isVeryLarge = totalPixels > LARGE_VIEWPORT_LIMIT;
    const currentBatchSize = isVeryLarge ? LARGE_BATCH_SIZE : BATCH_SIZE;
    const currentDelay = isVeryLarge ? LARGE_BATCH_DELAY_MS : BATCH_DELAY_MS;

    // Process in batches
    for (let i = 0; i < allCoords.length; i += currentBatchSize) {
      const batch = allCoords.slice(i, i + currentBatchSize);
      const batchPromises = batch.map(({ x, y }) =>
        this.getPixel(x, y).then((pixel) => {
          // Cache ALL pixels that exist (have been purchased)
          if (pixel) {
            pixels.set(`${x},${y}`, pixel);
          }
        })
      );

      await Promise.all(batchPromises);

      // Add small delay between batches (except for last batch)
      if (i + currentBatchSize < allCoords.length) {
        await new Promise(resolve => setTimeout(resolve, currentDelay));
      }

      // Log progress for large viewports
      if (isVeryLarge && i % 1000 === 0) {
        console.log(`[Pixel] Loading progress: ${i}/${allCoords.length} pixels checked...`);
      }
    }

    const sizeLabel = isVeryLarge ? 'very large' : 'medium';
    console.log(`[Pixel] Loaded ${pixels.size} purchased pixels in ${sizeLabel} viewport (batched)`);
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
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async getPixelsByOwner(_ownerAddress: string): Promise<Pixel[]> {
    // This would need an indexer in production
    // For now, return empty - not implemented on-chain
    console.warn('getPixelsByOwner requires an indexer, returning empty');
    return [];
  }

  /**
   * Set colors for multiple pixels (batch operation)
   * Executes transactions sequentially to avoid nonce issues
   */
  async setColorsInBatch(
    callerAddress: string,
    pixels: Array<{ x: number; y: number; color: number }>,
    onProgress?: (completed: number, total: number) => void
  ): Promise<{ success: number; failed: number; errors: string[] }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    const total = pixels.length;

    for (let i = 0; i < pixels.length; i++) {
      const { x, y, color } = pixels[i];

      try {
        const result = await this.setColor(callerAddress, x, y, color);

        if (result.success) {
          results.success++;
        } else {
          results.failed++;
          results.errors.push(`Pixel (${x},${y}): ${result.error || 'Unknown error'}`);
        }
      } catch (error) {
        results.failed++;
        results.errors.push(
          `Pixel (${x},${y}): ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }

      // Report progress
      if (onProgress) {
        onProgress(i + 1, total);
      }

      // Small delay to avoid rate limiting
      if (i < pixels.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    return results;
  }

  /**
   * Upload image and apply to pixels in one operation
   */
  async uploadAndApplyImage(
    callerAddress: string,
    startX: number,
    startY: number,
    width: number,
    height: number,
    imageHash: Uint8Array,
    linkUrl: string,
    pixelColors: Array<{ x: number; y: number; color: number }>,
    onProgress?: (step: string, progress: number) => void
  ): Promise<TransactionResult> {
    try {
      // Step 1: Merge pixels (if width or height > 1)
      if (width > 1 || height > 1) {
        onProgress?.('Merging pixels...', 10);
        const mergeResult = await this.mergePixels(
          callerAddress,
          startX,
          startY,
          width,
          height,
          imageHash
        );

        if (!mergeResult.success) {
          return mergeResult;
        }
      }

      // Step 2: Set image on the parent pixel
      onProgress?.('Storing image reference...', 30);
      const imageResult = await this.setImage(
        callerAddress,
        startX,
        startY,
        imageHash,
        linkUrl
      );

      if (!imageResult.success) {
        return imageResult;
      }

      // Step 3: Apply colors to individual pixels (optional, for non-merged preview)
      if (pixelColors.length > 0 && pixelColors.length <= 50) {
        onProgress?.('Applying pixel colors...', 50);
        await this.setColorsInBatch(
          callerAddress,
          pixelColors,
          (completed, total) => {
            const progress = 50 + (completed / total) * 40;
            onProgress?.(`Applying colors (${completed}/${total})...`, progress);
          }
        );
      }

      onProgress?.('Complete!', 100);

      return {
        success: true,
        txHash: imageResult.txHash,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload image',
      };
    }
  }

  // ===========================================================================
  // MARKETPLACE FUNCTIONS
  // ===========================================================================

  /**
   * List a pixel for sale on the secondary market
   * @param ownerAddress The owner listing the pixel
   * @param x X coordinate
   * @param y Y coordinate
   * @param priceXLM Price in XLM
   */
  async listForSale(
    ownerAddress: string,
    x: number,
    y: number,
    priceXLM: number
  ): Promise<TransactionResult> {
    const priceStroops = xlmToStroops(priceXLM);

    // Contract signature: list_for_sale(seller: Address, x: u32, y: u32, price: i128)
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'list_for_sale',
      [
        SorobanServiceClass.toAddress(ownerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
        SorobanServiceClass.toI128(priceStroops),
      ],
      ownerAddress
    );
  }

  /**
   * Cancel a marketplace listing
   */
  async cancelListing(ownerAddress: string, x: number, y: number): Promise<TransactionResult> {
    // Contract signature: cancel_listing(seller: Address, x: u32, y: u32)
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'cancel_listing',
      [
        SorobanServiceClass.toAddress(ownerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
      ],
      ownerAddress
    );
  }

  /**
   * Buy a listed pixel from the marketplace
   * Buyer pays the full price, 3% goes to treasury, 97% to seller
   */
  async buyListed(buyerAddress: string, x: number, y: number): Promise<TransactionResult> {
    // Contract signature: buy_listed(buyer: Address, x: u32, y: u32)
    return sorobanService.executeTransaction(
      CONTRACT_ID,
      'buy_listed',
      [
        SorobanServiceClass.toAddress(buyerAddress),
        SorobanServiceClass.toU32(x),
        SorobanServiceClass.toU32(y),
      ],
      buyerAddress
    );
  }

  /**
   * Get a marketplace listing price for a pixel
   * Contract signature: get_listing_price(x: u32, y: u32) -> Option<i128>
   */
  async getListing(x: number, y: number): Promise<SaleListing | null> {
    // Contract returns just the price, not a full struct
    const result = await sorobanService.simulateCall<bigint | null>(
      CONTRACT_ID,
      'get_listing_price',
      [SorobanServiceClass.toU32(x), SorobanServiceClass.toU32(y)]
    );

    if (!result.success || result.result === null || result.result === undefined) {
      return null;
    }

    // Construct listing from price and coordinates
    const priceStroops = BigInt(result.result);
    return {
      x,
      y,
      pixelId: y * 200 + x, // For display purposes only
      seller: '', // Not available from get_listing_price
      priceXLM: stroopsToXLM(priceStroops),
      listedAt: new Date(), // Not available from contract
    };
  }

  /**
   * Calculate the breakdown of a marketplace purchase
   */
  calculatePurchaseBreakdown(priceXLM: number): {
    totalXLM: number;
    sellerXLM: number;
    feeXLM: number;
    feePercent: number;
  } {
    const priceStroops = xlmToStroops(priceXLM);
    const feeStroops = calculateProtocolFee(priceStroops);
    const sellerStroops = calculateSellerAmount(priceStroops);

    return {
      totalXLM: priceXLM,
      sellerXLM: stroopsToXLM(sellerStroops),
      feeXLM: stroopsToXLM(feeStroops),
      feePercent: (PROTOCOL_FEE_BPS / BPS_DIVISOR) * 100,
    };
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
