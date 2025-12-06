// =============================================================================
// Batch Sync API - Sync specific pixels from blockchain to Redis
// =============================================================================
//
// This endpoint reads pixels from the blockchain and saves them to Redis.
// Used to sync existing pixels that were purchased before the sync system.
//
// POST /api/pixels/sync/batch - Sync a list of specific coordinates
// =============================================================================

import { NextResponse } from 'next/server';
import { getRedis, REDIS_KEYS } from '@/core/config/redis';

export const runtime = 'edge';

// Note: This endpoint receives pre-fetched pixel data from the client
// because the blockchain SDK is too heavy for Edge runtime

interface PixelData {
  x: number;
  y: number;
  color: number;
  owner: string | null;
  lastModified: string;
  isMerged: boolean;
  imageHash: string | null;
  linkUrl: string | null;
}

interface BatchSyncWithDataRequest {
  pixels: PixelData[];
}

// Security: Limit batch size to prevent abuse
const MAX_BATCH_SIZE = 500;
const MAX_REQUEST_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(request: Request) {
  try {
    // Check Content-Length header to prevent large payload attacks
    const contentLength = request.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > MAX_REQUEST_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: `Request too large. Maximum size is ${MAX_REQUEST_SIZE_BYTES / 1024 / 1024}MB` },
        { status: 413 }
      );
    }

    const body = await request.json();

    // Check if this is a request with pixel data or just coordinates
    if (body.pixels && Array.isArray(body.pixels)) {
      // Enforce batch size limit
      if (body.pixels.length > MAX_BATCH_SIZE) {
        return NextResponse.json(
          {
            success: false,
            error: `Batch size exceeds limit. Maximum ${MAX_BATCH_SIZE} pixels per request, received ${body.pixels.length}`,
            hint: 'Split your request into smaller batches',
          },
          { status: 400 }
        );
      }

      // Direct sync with provided pixel data
      return await syncWithPixelData(body as BatchSyncWithDataRequest);
    }

    // Return instructions for client-side fetching
    return NextResponse.json({
      success: false,
      error: 'Please provide pixel data. Use pixelSyncService.syncAfterBatchTransaction() on the client side.',
      message: 'Edge runtime cannot call Soroban RPC directly. Fetch pixels client-side and send the data here.',
    }, { status: 400 });

  } catch (error) {
    console.error('[API/sync/batch] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Batch sync failed',
      },
      { status: 500 }
    );
  }
}

async function syncWithPixelData(body: BatchSyncWithDataRequest) {
  const { pixels } = body;

  if (!pixels || pixels.length === 0) {
    return NextResponse.json(
      { success: false, error: 'No pixels provided' },
      { status: 400 }
    );
  }

  // Check if Redis is configured
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return NextResponse.json({
      success: true,
      synced: 0,
      message: 'Redis not configured - pixels not cached',
    });
  }

  const redis = getRedis();

  // Build hash entries for bulk insert
  const hashEntries: Record<string, PixelData> = {};
  let ownedCount = 0;

  for (const pixel of pixels) {
    if (pixel.owner) {
      // Only sync pixels that have an owner (purchased pixels)
      const key = `${pixel.x},${pixel.y}`;
      hashEntries[key] = pixel;
      ownedCount++;
    }
  }

  if (ownedCount === 0) {
    return NextResponse.json({
      success: true,
      synced: 0,
      message: 'No owned pixels to sync',
    });
  }

  // Bulk insert to Redis
  await redis.hset(REDIS_KEYS.PIXELS_HASH, hashEntries);

  // Update sync metadata
  await redis.hset(REDIS_KEYS.PIXELS_HASH + ':meta', {
    lastSync: new Date().toISOString(),
    lastSyncSource: 'batch',
    lastSyncCount: ownedCount,
  });

  console.log(`[API/sync/batch] Synced ${ownedCount} owned pixels to Redis`);

  return NextResponse.json({
    success: true,
    synced: ownedCount,
    total: pixels.length,
    source: 'batch',
  });
}

// GET - Return sync instructions
export async function GET() {
  return NextResponse.json({
    success: true,
    instructions: {
      method: 'POST',
      description: 'Sync pixels to Redis cache',
      usage: 'Send pixel data fetched from blockchain',
      limits: {
        maxBatchSize: MAX_BATCH_SIZE,
        maxRequestSize: `${MAX_REQUEST_SIZE_BYTES / 1024 / 1024}MB`,
      },
      example: {
        pixels: [
          {
            x: 98,
            y: 98,
            color: 16777215,
            owner: 'GXXX...',
            lastModified: '2025-12-06T04:35:12.000Z',
            isMerged: false,
            imageHash: null,
            linkUrl: null,
          },
        ],
      },
    },
  });
}
