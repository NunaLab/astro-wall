// =============================================================================
// Pixel Sync Service - Professional synchronization layer
// Strategy: Blockchain is source of truth, Redis is fast cache
// =============================================================================
//
// Architecture:
// ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
// │  Blockchain │ ──► │  Sync Layer │ ──► │    Redis    │
// │  (Soroban)  │     │  (This Svc) │     │   (Cache)   │
// └─────────────┘     └─────────────┘     └─────────────┘
//         ▲                   │                   │
//         │                   ▼                   ▼
//         │           ┌─────────────┐     ┌─────────────┐
//         └───────────│   Memory    │◄────│     UI      │
//                     │   Cache     │     │  (Provider) │
//                     └─────────────┘     └─────────────┘
//
// Data Flow:
// 1. READ:  Memory → Redis → Blockchain (fallback chain)
// 2. WRITE: Blockchain → Redis → Memory (sync chain)
// 3. SELECT: Always verify with Blockchain for fresh data
// =============================================================================

import { pixelService } from './pixel.service';
import type { Pixel } from '../contracts/types';

// =============================================================================
// Types
// =============================================================================

export interface SyncResult {
  success: boolean;
  synced: number;
  failed: number;
  errors: string[];
  source: 'blockchain' | 'redis' | 'memory';
}

export interface SyncOptions {
  /** Force refresh from blockchain even if cached */
  forceRefresh?: boolean;
  /** Sync specific coordinates only */
  coordinates?: Array<{ x: number; y: number }>;
  /** Callback for progress updates */
  onProgress?: (synced: number, total: number) => void;
}

interface PixelCacheEntry {
  pixel: Pixel;
  timestamp: number;
  verified: boolean; // true if verified against blockchain
}

// =============================================================================
// Constants
// =============================================================================

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for unverified cache
const VERIFIED_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes for verified cache
const BATCH_SIZE = 50; // Pixels per batch for blockchain sync
const BATCH_DELAY_MS = 100; // Delay between batches to avoid rate limiting

// =============================================================================
// Pixel Sync Service Class
// =============================================================================

class PixelSyncServiceClass {
  // In-memory cache with metadata
  private cache = new Map<string, PixelCacheEntry>();

  // Track ongoing sync operations to prevent duplicates
  private syncInProgress = new Set<string>();

  // Track last full sync time
  private lastFullSync: number = 0;

  // ==========================================================================
  // PUBLIC API
  // ==========================================================================

  /**
   * Get a pixel with smart caching strategy
   * Priority: Memory (if fresh) → Redis → Blockchain
   */
  async getPixel(x: number, y: number, options?: { forceRefresh?: boolean }): Promise<Pixel | null> {
    const key = `${x},${y}`;

    // 1. Check memory cache (fastest)
    if (!options?.forceRefresh) {
      const cached = this.getFromMemoryCache(key);
      if (cached) {
        console.debug(`[Sync] Cache hit for (${x},${y})`);
        return cached;
      }
    }

    // 2. Try Redis cache
    const redisPixel = await this.getFromRedis(x, y);
    if (redisPixel && !options?.forceRefresh) {
      this.setMemoryCache(key, redisPixel, false);
      return redisPixel;
    }

    // 3. Fetch from blockchain (source of truth)
    const blockchainPixel = await this.getFromBlockchain(x, y);
    if (blockchainPixel) {
      // Sync to Redis and memory
      await this.syncPixelToRedis(blockchainPixel);
      this.setMemoryCache(key, blockchainPixel, true);
      return blockchainPixel;
    }

    return null;
  }

  /**
   * Get multiple pixels efficiently
   * Uses batching and parallel requests
   */
  async getPixels(coordinates: Array<{ x: number; y: number }>): Promise<Map<string, Pixel>> {
    const result = new Map<string, Pixel>();
    const toFetch: Array<{ x: number; y: number }> = [];

    // 1. Check memory cache first
    for (const { x, y } of coordinates) {
      const key = `${x},${y}`;
      const cached = this.getFromMemoryCache(key);
      if (cached) {
        result.set(key, cached);
      } else {
        toFetch.push({ x, y });
      }
    }

    if (toFetch.length === 0) {
      return result;
    }

    // 2. Fetch remaining from Redis in batch
    const redisPixels = await this.getMultipleFromRedis(toFetch);
    const stillToFetch: Array<{ x: number; y: number }> = [];

    for (const { x, y } of toFetch) {
      const key = `${x},${y}`;
      const pixel = redisPixels.get(key);
      if (pixel) {
        result.set(key, pixel);
        this.setMemoryCache(key, pixel, false);
      } else {
        stillToFetch.push({ x, y });
      }
    }

    // 3. Fetch remaining from blockchain
    if (stillToFetch.length > 0) {
      const blockchainPixels = await this.getMultipleFromBlockchain(stillToFetch);
      for (const [key, pixel] of blockchainPixels) {
        result.set(key, pixel);
        this.setMemoryCache(key, pixel, true);
        // Sync to Redis in background
        this.syncPixelToRedis(pixel).catch(() => {});
      }
    }

    return result;
  }

  /**
   * Sync a pixel after a transaction (buy, setColor, etc.)
   * This is the primary method to call after any blockchain write
   */
  async syncAfterTransaction(x: number, y: number): Promise<Pixel | null> {
    const key = `${x},${y}`;
    console.log(`[Sync] Syncing pixel (${x},${y}) after transaction...`);

    // Always fetch fresh from blockchain after a transaction
    const pixel = await this.getFromBlockchain(x, y);

    if (pixel) {
      // Update all caches
      await this.syncPixelToRedis(pixel);
      this.setMemoryCache(key, pixel, true);
      console.log(`[Sync] Pixel (${x},${y}) synced successfully`);
    }

    return pixel;
  }

  /**
   * Sync multiple pixels after a batch transaction
   */
  async syncAfterBatchTransaction(
    coordinates: Array<{ x: number; y: number }>,
    onProgress?: (synced: number, total: number) => void
  ): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      synced: 0,
      failed: 0,
      errors: [],
      source: 'blockchain',
    };

    const total = coordinates.length;

    for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
      const batch = coordinates.slice(i, i + BATCH_SIZE);

      const pixels = await this.getMultipleFromBlockchain(batch);

      for (const { x, y } of batch) {
        const key = `${x},${y}`;
        const pixel = pixels.get(key);

        if (pixel) {
          await this.syncPixelToRedis(pixel);
          this.setMemoryCache(key, pixel, true);
          result.synced++;
        } else {
          result.failed++;
          result.errors.push(`Failed to sync (${x},${y})`);
        }
      }

      onProgress?.(Math.min(i + BATCH_SIZE, total), total);

      // Small delay between batches
      if (i + BATCH_SIZE < coordinates.length) {
        await this.delay(BATCH_DELAY_MS);
      }
    }

    result.success = result.failed === 0;
    return result;
  }

  /**
   * Sync all pixels in a viewport from blockchain
   * Use sparingly - this is expensive
   */
  async syncViewport(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    onProgress?: (synced: number, total: number) => void
  ): Promise<SyncResult> {
    const coordinates: Array<{ x: number; y: number }> = [];

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        coordinates.push({ x, y });
      }
    }

    return this.syncAfterBatchTransaction(coordinates, onProgress);
  }

  /**
   * Verify a pixel against blockchain
   * Updates cache if different
   */
  async verifyPixel(x: number, y: number): Promise<{ valid: boolean; pixel: Pixel | null }> {
    const key = `${x},${y}`;
    const cached = this.cache.get(key);
    const blockchain = await this.getFromBlockchain(x, y);

    if (!blockchain) {
      // Pixel doesn't exist on blockchain
      if (cached) {
        this.cache.delete(key);
        await this.deleteFromRedis(x, y);
      }
      return { valid: true, pixel: null };
    }

    // Check if cache is stale
    const isStale = !cached ||
      cached.pixel.color !== blockchain.color ||
      cached.pixel.owner !== blockchain.owner;

    if (isStale) {
      await this.syncPixelToRedis(blockchain);
      this.setMemoryCache(key, blockchain, true);
    }

    return { valid: !isStale, pixel: blockchain };
  }

  /**
   * Get all cached pixels (for initial render)
   */
  getAllCachedPixels(): Map<string, Pixel> {
    const result = new Map<string, Pixel>();
    for (const [key, entry] of this.cache) {
      result.set(key, entry.pixel);
    }
    return result;
  }

  /**
   * Sync known pixel coordinates from blockchain
   * Use this to sync existing pixels that were purchased before the sync system
   */
  async syncKnownPixels(
    coordinates: Array<{ x: number; y: number }>,
    onProgress?: (synced: number, total: number) => void
  ): Promise<{ synced: number; pixels: Pixel[] }> {
    console.log(`[Sync] Syncing ${coordinates.length} known pixels from blockchain...`);

    const pixels: Pixel[] = [];
    const total = coordinates.length;

    for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
      const batch = coordinates.slice(i, i + BATCH_SIZE);
      const batchPixels = await this.getMultipleFromBlockchain(batch);

      for (const pixel of batchPixels.values()) {
        pixels.push(pixel);
        const key = `${pixel.x},${pixel.y}`;
        this.setMemoryCache(key, pixel, true);
      }

      onProgress?.(Math.min(i + BATCH_SIZE, total), total);

      if (i + BATCH_SIZE < total) {
        await this.delay(BATCH_DELAY_MS);
      }
    }

    // Bulk sync to Redis
    if (pixels.length > 0) {
      await this.syncMultipleToRedis(pixels, 'blockchain');
    }

    console.log(`[Sync] Synced ${pixels.length} pixels from blockchain`);
    return { synced: pixels.length, pixels };
  }

  /**
   * Clear all caches
   */
  clearCache(): void {
    this.cache.clear();
    this.lastFullSync = 0;
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    memorySize: number;
    verifiedCount: number;
    lastFullSync: Date | null;
  } {
    let verifiedCount = 0;
    for (const entry of this.cache.values()) {
      if (entry.verified) verifiedCount++;
    }

    return {
      memorySize: this.cache.size,
      verifiedCount,
      lastFullSync: this.lastFullSync > 0 ? new Date(this.lastFullSync) : null,
    };
  }

  // ==========================================================================
  // PRIVATE METHODS - Cache Operations
  // ==========================================================================

  private getFromMemoryCache(key: string): Pixel | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const ttl = entry.verified ? VERIFIED_CACHE_TTL_MS : CACHE_TTL_MS;
    const isExpired = Date.now() - entry.timestamp > ttl;

    if (isExpired) {
      // Don't delete, just mark as needing refresh
      return null;
    }

    return entry.pixel;
  }

  private setMemoryCache(key: string, pixel: Pixel, verified: boolean): void {
    this.cache.set(key, {
      pixel,
      timestamp: Date.now(),
      verified,
    });
  }

  // ==========================================================================
  // PRIVATE METHODS - Redis Operations
  // ==========================================================================

  private async getFromRedis(x: number, y: number): Promise<Pixel | null> {
    try {
      const response = await fetch(`/api/pixels?x=${x}&y=${y}`);
      if (!response.ok) return null;

      const data = await response.json();
      if (!data.success || !data.pixel) return null;

      return this.deserializePixel(data.pixel);
    } catch (error) {
      console.warn(`[Sync] Redis read failed for (${x},${y}):`, error);
      return null;
    }
  }

  private async getMultipleFromRedis(
    coordinates: Array<{ x: number; y: number }>
  ): Promise<Map<string, Pixel>> {
    const result = new Map<string, Pixel>();

    try {
      // Use the batch endpoint
      const response = await fetch('/api/pixels');
      if (!response.ok) return result;

      const data = await response.json();
      if (!data.success || !data.pixels) return result;

      // Filter to only requested coordinates
      const coordSet = new Set(coordinates.map(c => `${c.x},${c.y}`));

      for (const serialized of data.pixels) {
        const key = `${serialized.x},${serialized.y}`;
        if (coordSet.has(key)) {
          result.set(key, this.deserializePixel(serialized));
        }
      }
    } catch (error) {
      console.warn('[Sync] Redis batch read failed:', error);
    }

    return result;
  }

  private async syncPixelToRedis(pixel: Pixel): Promise<boolean> {
    try {
      const response = await fetch('/api/pixels/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pixels: [this.serializePixel(pixel)],
          source: 'blockchain',
        }),
      });

      return response.ok;
    } catch (error) {
      console.warn(`[Sync] Redis write failed for (${pixel.x},${pixel.y}):`, error);
      return false;
    }
  }

  /**
   * Sync multiple pixels to Redis in one request
   */
  async syncMultipleToRedis(pixels: Pixel[], source: 'blockchain' | 'transaction' = 'blockchain'): Promise<boolean> {
    if (pixels.length === 0) return true;

    try {
      const response = await fetch('/api/pixels/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pixels: pixels.map(p => this.serializePixel(p)),
          source,
        }),
      });

      const data = await response.json();
      console.log(`[Sync] Bulk synced ${data.synced || 0} pixels to Redis`);
      return response.ok;
    } catch (error) {
      console.warn('[Sync] Bulk Redis write failed:', error);
      return false;
    }
  }

  private async deleteFromRedis(x: number, y: number): Promise<boolean> {
    try {
      const response = await fetch(`/api/pixels?x=${x}&y=${y}`, {
        method: 'DELETE',
      });
      return response.ok;
    } catch (error) {
      console.warn(`[Sync] Redis delete failed for (${x},${y}):`, error);
      return false;
    }
  }

  // ==========================================================================
  // PRIVATE METHODS - Blockchain Operations
  // ==========================================================================

  private async getFromBlockchain(x: number, y: number): Promise<Pixel | null> {
    try {
      return await pixelService.getPixel(x, y);
    } catch (error) {
      console.error(`[Sync] Blockchain read failed for (${x},${y}):`, error);
      return null;
    }
  }

  private async getMultipleFromBlockchain(
    coordinates: Array<{ x: number; y: number }>
  ): Promise<Map<string, Pixel>> {
    const result = new Map<string, Pixel>();

    // Process in batches to avoid overwhelming RPC
    for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
      const batch = coordinates.slice(i, i + BATCH_SIZE);

      const promises = batch.map(async ({ x, y }) => {
        const pixel = await this.getFromBlockchain(x, y);
        return { x, y, pixel };
      });

      const results = await Promise.all(promises);

      for (const { x, y, pixel } of results) {
        if (pixel) {
          result.set(`${x},${y}`, pixel);
        }
      }

      // Small delay between batches
      if (i + BATCH_SIZE < coordinates.length) {
        await this.delay(BATCH_DELAY_MS);
      }
    }

    return result;
  }

  // ==========================================================================
  // PRIVATE METHODS - Utilities
  // ==========================================================================

  private serializePixel(pixel: Pixel): Record<string, unknown> {
    return {
      x: pixel.x,
      y: pixel.y,
      color: pixel.color,
      owner: pixel.owner,
      lastModified: pixel.lastModified instanceof Date
        ? pixel.lastModified.toISOString()
        : pixel.lastModified,
      isMerged: pixel.isMerged,
      imageHash: pixel.imageHash,
      linkUrl: pixel.linkUrl,
    };
  }

  private deserializePixel(data: Record<string, unknown>): Pixel {
    return {
      x: data.x as number,
      y: data.y as number,
      color: data.color as number,
      owner: data.owner as string | null,
      lastModified: new Date(data.lastModified as string),
      isMerged: data.isMerged as boolean,
      imageHash: data.imageHash as string | null,
      linkUrl: data.linkUrl as string | null,
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// =============================================================================
// Export Singleton
// =============================================================================

export const pixelSyncService = new PixelSyncServiceClass();

// Export class for testing
export { PixelSyncServiceClass };
