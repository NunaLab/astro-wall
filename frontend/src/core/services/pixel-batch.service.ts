// =============================================================================
// Pixel Batch Service - Scalable pixel loading using Upstash Redis
// Strategy: Fetch all pixels in ONE HTTP request from Redis API
// This is FREE and truly scalable
// =============================================================================

import { nativeToScVal } from '@stellar/stellar-sdk';
import { sorobanService } from './soroban.service';
import { env } from '../config/env';
import type { Pixel } from '../contracts/types';

// =============================================================================
// Constants
// =============================================================================

const CONTRACT_ID = env.PIXEL_GRID_CORE_CONTRACT_ID;

// =============================================================================
// Types
// =============================================================================

interface PixelApiResponse {
  success: boolean;
  pixels: SerializedPixel[];
  count: number;
  source: string;
  error?: string;
}

interface SerializedPixel {
  x: number;
  y: number;
  color: number;
  owner: string | null;
  lastModified: string;
  isMerged: boolean;
  imageHash: string | null;
  linkUrl: string | null;
}

// =============================================================================
// Pixel Batch Service
// =============================================================================

class PixelBatchServiceClass {
  private memoryCache = new Map<string, Pixel>();
  private pendingFetches = new Map<string, Promise<Pixel | null>>();
  private allPixelsLoaded = false;

  /**
   * Load all pixels from Redis in ONE request
   * This is the scalable solution
   */
  async loadAllPixels(
    _gridWidth: number,
    _gridHeight: number,
    _onProgress?: (loaded: number, total: number) => void
  ): Promise<Map<string, Pixel>> {
    console.log('[PixelBatch] Loading all pixels from Redis API...');
    const startTime = performance.now();

    try {
      const response = await fetch('/api/pixels');

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data: PixelApiResponse = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Unknown error');
      }

      // Convert to Pixel objects and cache
      const pixels = new Map<string, Pixel>();

      for (const serialized of data.pixels) {
        const pixel = this.deserializePixel(serialized);
        const key = `${pixel.x},${pixel.y}`;
        pixels.set(key, pixel);
        this.memoryCache.set(key, pixel);
      }

      this.allPixelsLoaded = true;
      const elapsed = performance.now() - startTime;
      console.log(`[PixelBatch] Loaded ${pixels.size} pixels from Redis in ${Math.round(elapsed)}ms`);

      _onProgress?.(pixels.size, pixels.size);
      return pixels;
    } catch (error) {
      console.error('[PixelBatch] Error loading from Redis:', error);
      // Return cached data if available
      return new Map(this.memoryCache);
    }
  }

  /**
   * Get cached pixels (instant, no network)
   */
  async getCachedPixels(): Promise<Map<string, Pixel>> {
    return new Map(this.memoryCache);
  }

  /**
   * Get a single pixel - checks cache first, then fetches
   */
  async getPixel(x: number, y: number): Promise<Pixel | null> {
    const key = `${x},${y}`;

    // 1. Check memory cache
    if (this.memoryCache.has(key)) {
      return this.memoryCache.get(key)!;
    }

    // 2. Check if already fetching
    if (this.pendingFetches.has(key)) {
      return this.pendingFetches.get(key)!;
    }

    // 3. Fetch from RPC (for single pixel requests)
    const fetchPromise = this.fetchPixelFromRPC(x, y);
    this.pendingFetches.set(key, fetchPromise);

    try {
      const pixel = await fetchPromise;
      if (pixel) {
        this.memoryCache.set(key, pixel);
        // Also save to Redis
        this.savePixelToRedis(pixel).catch(() => {});
      }
      return pixel;
    } finally {
      this.pendingFetches.delete(key);
    }
  }

  /**
   * Save a pixel to Redis (after purchase/update)
   */
  async savePixelToRedis(pixel: Pixel): Promise<void> {
    try {
      const response = await fetch('/api/pixels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pixel }),
      });

      if (!response.ok) {
        console.warn('[PixelBatch] Failed to save pixel to Redis');
      }
    } catch (error) {
      console.warn('[PixelBatch] Error saving to Redis:', error);
    }
  }

  /**
   * Update a pixel in cache and Redis
   */
  updatePixelInCache(pixel: Pixel): void {
    const key = `${pixel.x},${pixel.y}`;
    this.memoryCache.set(key, pixel);
    this.savePixelToRedis(pixel).catch(() => {});
  }

  /**
   * Fetch a single pixel from RPC
   */
  private async fetchPixelFromRPC(x: number, y: number): Promise<Pixel | null> {
    if (!CONTRACT_ID) return null;

    try {
      const result = await sorobanService.simulateCall<{
        color: number;
        owner: string | null;
        last_modified: bigint;
        is_merged: boolean;
        image_hash: Uint8Array | null;
        link_url: string | null;
      } | null>(
        CONTRACT_ID,
        'get_pixel',
        [
          nativeToScVal(x, { type: 'u32' }),
          nativeToScVal(y, { type: 'u32' }),
        ]
      );

      if (!result.success || !result.result) {
        return null;
      }

      const data = result.result;
      return {
        x,
        y,
        color: data.color,
        owner: data.owner,
        lastModified: new Date(Number(data.last_modified) * 1000),
        isMerged: data.is_merged,
        imageHash: data.image_hash ? this.bytesToHex(data.image_hash) : null,
        linkUrl: data.link_url,
      };
    } catch (error) {
      console.error(`[PixelBatch] Error fetching pixel (${x},${y}):`, error);
      return null;
    }
  }

  /**
   * Deserialize a pixel from API response
   */
  private deserializePixel(serialized: SerializedPixel): Pixel {
    return {
      x: serialized.x,
      y: serialized.y,
      color: serialized.color,
      owner: serialized.owner,
      lastModified: new Date(serialized.lastModified),
      isMerged: serialized.isMerged,
      imageHash: serialized.imageHash,
      linkUrl: serialized.linkUrl,
    };
  }

  private bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Clear all cached data
   */
  async clearCache(): Promise<void> {
    this.memoryCache.clear();
    this.allPixelsLoaded = false;
  }

  /**
   * Check if all pixels are loaded
   */
  isAllPixelsLoaded(): boolean {
    return this.allPixelsLoaded;
  }
}

// Export singleton
export const pixelBatchService = new PixelBatchServiceClass();
