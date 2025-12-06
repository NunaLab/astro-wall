// =============================================================================
// Pixels API - Fetch all pixels from Upstash Redis
// This is the scalable solution - all pixels in one HTTP request
// =============================================================================

import { NextResponse } from 'next/server';
import { getRedis, REDIS_KEYS } from '@/core/config/redis';
import type { Pixel } from '@/core/contracts/types';

export const runtime = 'edge'; // Use edge runtime for speed

// Serializable pixel type for JSON
interface SerializedPixel {
  x: number;
  y: number;
  color: number;
  owner: string | null;
  lastModified: string; // ISO string
  isMerged: boolean;
  imageHash: string | null;
  linkUrl: string | null;
}

export async function GET() {
  try {
    // Check if Redis is configured
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      // Return empty array instantly - pixels will show with default colors
      return NextResponse.json({
        success: true,
        pixels: [],
        count: 0,
        source: 'none',
        message: 'Redis not configured - using default colors',
      });
    }

    const redis = getRedis();

    // Get all pixels from hash in one call
    const pixelsHash = await redis.hgetall<Record<string, SerializedPixel>>(REDIS_KEYS.PIXELS_HASH);

    if (!pixelsHash) {
      return NextResponse.json({
        success: true,
        pixels: [],
        count: 0,
        source: 'redis',
      });
    }

    // Convert to array
    const pixels = Object.values(pixelsHash);

    return NextResponse.json({
      success: true,
      pixels,
      count: pixels.length,
      source: 'redis',
    });
  } catch (error) {
    console.error('[API/pixels] Error:', error);
    // Return empty array on error - don't block UI
    return NextResponse.json({
      success: true,
      pixels: [],
      count: 0,
      source: 'error',
      message: error instanceof Error ? error.message : 'Redis unavailable',
    });
  }
}

// POST - Save/update a pixel in Redis
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { pixel } = body as { pixel: Pixel };

    if (!pixel || pixel.x === undefined || pixel.y === undefined) {
      return NextResponse.json(
        { success: false, error: 'Invalid pixel data' },
        { status: 400 }
      );
    }

    const redis = getRedis();
    const key = `${pixel.x},${pixel.y}`;

    // Serialize pixel for storage
    const serialized: SerializedPixel = {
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

    // Save to hash
    await redis.hset(REDIS_KEYS.PIXELS_HASH, { [key]: serialized });

    return NextResponse.json({
      success: true,
      message: 'Pixel saved',
    });
  } catch (error) {
    console.error('[API/pixels] POST Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to save pixel' },
      { status: 500 }
    );
  }
}

// DELETE - Remove a pixel from Redis
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const x = searchParams.get('x');
    const y = searchParams.get('y');

    if (x === null || y === null) {
      return NextResponse.json(
        { success: false, error: 'Missing x or y parameter' },
        { status: 400 }
      );
    }

    const redis = getRedis();
    const key = `${x},${y}`;

    await redis.hdel(REDIS_KEYS.PIXELS_HASH, key);

    return NextResponse.json({
      success: true,
      message: 'Pixel deleted',
    });
  } catch (error) {
    console.error('[API/pixels] DELETE Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete pixel' },
      { status: 500 }
    );
  }
}
