// =============================================================================
// Pixels Sync API - Synchronize pixels from blockchain to Redis
// =============================================================================
//
// This API receives pixel data from the client (which fetches from blockchain)
// and saves it to Redis for fast subsequent reads.
//
// POST /api/pixels/sync - Bulk sync multiple pixels
// GET  /api/pixels/sync?x=10&y=20 - Get sync status for a pixel
// =============================================================================

import { NextResponse } from 'next/server';
import { getRedis, REDIS_KEYS } from '@/core/config/redis';

export const runtime = 'edge';

// =============================================================================
// Types
// =============================================================================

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

interface SyncRequest {
  pixels: SerializedPixel[];
  source?: 'blockchain' | 'transaction';
}

// =============================================================================
// POST - Bulk sync pixels to Redis
// =============================================================================

export async function POST(request: Request) {
  try {
    const body: SyncRequest = await request.json();
    const { pixels, source = 'blockchain' } = body;

    if (!pixels || !Array.isArray(pixels) || pixels.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No pixels provided' },
        { status: 400 }
      );
    }

    // Validate pixel data
    for (const pixel of pixels) {
      if (pixel.x === undefined || pixel.y === undefined || pixel.color === undefined) {
        return NextResponse.json(
          { success: false, error: 'Invalid pixel data: missing required fields' },
          { status: 400 }
        );
      }
    }

    // Check if Redis is configured
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      // Redis not configured - return success but note it wasn't saved
      return NextResponse.json({
        success: true,
        synced: 0,
        message: 'Redis not configured - pixels not cached',
        source,
      });
    }

    const redis = getRedis();

    // Build the hash entries for bulk insert
    const hashEntries: Record<string, SerializedPixel> = {};

    for (const pixel of pixels) {
      const key = `${pixel.x},${pixel.y}`;
      hashEntries[key] = {
        x: pixel.x,
        y: pixel.y,
        color: pixel.color,
        owner: pixel.owner,
        lastModified: pixel.lastModified,
        isMerged: pixel.isMerged,
        imageHash: pixel.imageHash,
        linkUrl: pixel.linkUrl,
      };
    }

    // Bulk insert to Redis hash
    await redis.hset(REDIS_KEYS.PIXELS_HASH, hashEntries);

    // Track sync metadata
    await redis.hset(REDIS_KEYS.PIXELS_HASH + ':meta', {
      lastSync: new Date().toISOString(),
      lastSyncSource: source,
      lastSyncCount: pixels.length,
    });

    console.log(`[API/sync] Synced ${pixels.length} pixels from ${source}`);

    return NextResponse.json({
      success: true,
      synced: pixels.length,
      source,
    });
  } catch (error) {
    console.error('[API/sync] POST Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Sync failed',
      },
      { status: 500 }
    );
  }
}

// =============================================================================
// GET - Get sync status or single pixel
// =============================================================================

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const x = searchParams.get('x');
    const y = searchParams.get('y');

    // Check if Redis is configured
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      return NextResponse.json({
        success: true,
        configured: false,
        message: 'Redis not configured',
      });
    }

    const redis = getRedis();

    // If coordinates provided, get specific pixel
    if (x !== null && y !== null) {
      const key = `${x},${y}`;
      const pixel = await redis.hget<SerializedPixel>(REDIS_KEYS.PIXELS_HASH, key);

      return NextResponse.json({
        success: true,
        pixel: pixel || null,
        cached: pixel !== null,
      });
    }

    // Otherwise, return sync status
    const meta = await redis.hgetall<{
      lastSync: string;
      lastSyncSource: string;
      lastSyncCount: string;
    }>(REDIS_KEYS.PIXELS_HASH + ':meta');

    const totalCached = await redis.hlen(REDIS_KEYS.PIXELS_HASH);

    return NextResponse.json({
      success: true,
      configured: true,
      totalCached,
      lastSync: meta?.lastSync || null,
      lastSyncSource: meta?.lastSyncSource || null,
      lastSyncCount: meta?.lastSyncCount ? parseInt(meta.lastSyncCount) : 0,
    });
  } catch (error) {
    console.error('[API/sync] GET Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get sync status',
      },
      { status: 500 }
    );
  }
}

// =============================================================================
// DELETE - Clear sync cache (admin operation)
// =============================================================================

export async function DELETE() {
  try {
    // Check if Redis is configured
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      return NextResponse.json({
        success: true,
        message: 'Redis not configured - nothing to clear',
      });
    }

    const redis = getRedis();

    // Delete the pixels hash
    await redis.del(REDIS_KEYS.PIXELS_HASH);
    await redis.del(REDIS_KEYS.PIXELS_HASH + ':meta');

    console.log('[API/sync] Cache cleared');

    return NextResponse.json({
      success: true,
      message: 'Sync cache cleared',
    });
  } catch (error) {
    console.error('[API/sync] DELETE Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to clear cache',
      },
      { status: 500 }
    );
  }
}
