// =============================================================================
// Blockchain Pixels API - Direct Soroban RPC calls from server
// =============================================================================
//
// This API uses Node.js runtime (not Edge) to call Soroban RPC directly.
// It's the reliable way to sync blockchain data to Redis cache.
//
// GET  /api/blockchain/pixels?x=98&y=98 - Get pixel from blockchain
// POST /api/blockchain/pixels - Sync multiple pixels from blockchain to Redis
// =============================================================================

import { NextResponse } from 'next/server';
import {
  Contract,
  rpc,
  scValToNative,
  nativeToScVal,
  TransactionBuilder,
  Account,
} from '@stellar/stellar-sdk';

// Use Node.js runtime for full SDK support
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// =============================================================================
// Configuration
// =============================================================================

const RPC_URL = process.env.NEXT_PUBLIC_STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org';
const CONTRACT_ID = process.env.NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID || '';
const NETWORK_PASSPHRASE = process.env.NEXT_PUBLIC_STELLAR_NETWORK === 'mainnet'
  ? 'Public Global Stellar Network ; September 2015'
  : 'Test SDF Network ; September 2015';

// Redis config (optional)
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

// =============================================================================
// Types
// =============================================================================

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

interface SorobanPixelRaw {
  color: number;
  owner: string;
  last_modified: bigint;
  is_merged: boolean;
  image_hash: Buffer | null;
  link_url: string;
}

// Grid config cache for validation
let gridConfigCache: { width: number; height: number } | null = null;

// Type guard for Soroban pixel structure
function isSorobanPixelRaw(value: unknown): value is SorobanPixelRaw {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.color === 'number' &&
    (typeof obj.owner === 'string' || obj.owner === null) &&
    (typeof obj.last_modified === 'bigint' || typeof obj.last_modified === 'number') &&
    typeof obj.is_merged === 'boolean'
  );
}

// Validate coordinates are within grid bounds
function validateCoordinates(x: number, y: number): { valid: boolean; error?: string } {
  // Basic validation
  if (x < 0 || y < 0) {
    return { valid: false, error: 'Coordinates cannot be negative' };
  }

  // Max grid size validation (prevents extreme values)
  const MAX_GRID_SIZE = 1000;
  if (x >= MAX_GRID_SIZE || y >= MAX_GRID_SIZE) {
    return { valid: false, error: `Coordinates must be less than ${MAX_GRID_SIZE}` };
  }

  return { valid: true };
}

// =============================================================================
// Soroban RPC Client
// =============================================================================

// Dummy source address for simulations (used by all Stellar SDK users)
const DUMMY_SOURCE = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const DEFAULT_FEE = '100';
const TX_TIMEOUT = 30;

async function getPixelFromBlockchain(x: number, y: number): Promise<PixelData | null> {
  if (!CONTRACT_ID) {
    console.error('[Blockchain] No contract ID configured');
    return null;
  }

  try {
    const server = new rpc.Server(RPC_URL);
    const contract = new Contract(CONTRACT_ID);

    // Create a dummy account for simulation (standard pattern)
    const account = new Account(DUMMY_SOURCE, '0');

    // Build a proper transaction with the contract call
    const tx = new TransactionBuilder(account, {
      fee: DEFAULT_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(
        contract.call(
          'get_pixel',
          nativeToScVal(x, { type: 'u32' }),
          nativeToScVal(y, { type: 'u32' })
        )
      )
      .setTimeout(TX_TIMEOUT)
      .build();

    // Simulate the transaction
    const result = await server.simulateTransaction(tx);

    if (rpc.Api.isSimulationError(result)) {
      // Pixel doesn't exist (not purchased) or other error
      console.log(`[Blockchain] Simulation error for (${x},${y}):`, result.error);
      return null;
    }

    if (!rpc.Api.isSimulationSuccess(result)) {
      return null;
    }

    // Parse the result
    const returnValue = result.result?.retval;
    if (!returnValue) {
      return null;
    }

    // Check if it's an Option::None
    const scVal = returnValue;
    if (scVal.switch().name === 'scvVoid') {
      return null;
    }

    // Parse the pixel struct with type guard
    const native = scValToNative(scVal);
    if (!isSorobanPixelRaw(native)) {
      console.error(`[Blockchain] Invalid pixel structure from contract for (${x},${y}):`, native);
      return null;
    }

    // Convert to our format
    const pixel: PixelData = {
      x,
      y,
      color: native.color,
      owner: native.owner || null,
      lastModified: new Date(Number(native.last_modified) * 1000).toISOString(),
      isMerged: native.is_merged,
      imageHash: native.image_hash ? Buffer.from(native.image_hash).toString('hex') : null,
      linkUrl: native.link_url || null,
    };

    console.log(`[Blockchain] Found pixel (${x},${y}): owner=${pixel.owner?.slice(0,8)}..., color=${pixel.color}`);
    return pixel;
  } catch (error) {
    // Check if it's a "pixel not found" error (expected for unpurchased pixels)
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('HostError') || errorMessage.includes('not found')) {
      return null;
    }
    console.error(`[Blockchain] Error fetching pixel (${x},${y}):`, error);
    return null;
  }
}

// =============================================================================
// Redis Operations
// =============================================================================

async function savePixelToRedis(pixel: PixelData): Promise<boolean> {
  if (!REDIS_URL || !REDIS_TOKEN) {
    return false;
  }

  try {
    const key = `${pixel.x},${pixel.y}`;
    const response = await fetch(`${REDIS_URL}/hset/astrowall:pixels/${key}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pixel),
    });

    return response.ok;
  } catch (error) {
    console.error('[Blockchain] Redis save error:', error);
    return false;
  }
}

async function savePixelsToRedis(pixels: PixelData[]): Promise<number> {
  if (!REDIS_URL || !REDIS_TOKEN || pixels.length === 0) {
    return 0;
  }

  try {
    // Build HSET command for multiple fields
    const hashData: Record<string, string> = {};
    for (const pixel of pixels) {
      const key = `${pixel.x},${pixel.y}`;
      hashData[key] = JSON.stringify(pixel);
    }

    // Use Upstash REST API to set multiple hash fields
    const commands = Object.entries(hashData).map(([field, value]) =>
      ['HSET', 'astrowall:pixels', field, value]
    );

    const response = await fetch(`${REDIS_URL}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
    });

    if (!response.ok) {
      throw new Error(`Redis pipeline failed: ${response.status}`);
    }

    console.log(`[Blockchain] Saved ${pixels.length} pixels to Redis`);
    return pixels.length;
  } catch (error) {
    console.error('[Blockchain] Redis bulk save error:', error);
    return 0;
  }
}

// =============================================================================
// GET - Fetch single pixel from blockchain
// =============================================================================

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const xParam = searchParams.get('x');
    const yParam = searchParams.get('y');

    if (xParam === null || yParam === null) {
      return NextResponse.json(
        { success: false, error: 'Missing x or y parameter' },
        { status: 400 }
      );
    }

    const x = parseInt(xParam, 10);
    const y = parseInt(yParam, 10);

    if (isNaN(x) || isNaN(y)) {
      return NextResponse.json(
        { success: false, error: 'Invalid x or y parameter' },
        { status: 400 }
      );
    }

    // Validate coordinates are within bounds
    const coordValidation = validateCoordinates(x, y);
    if (!coordValidation.valid) {
      return NextResponse.json(
        { success: false, error: coordValidation.error },
        { status: 400 }
      );
    }

    console.log(`[Blockchain] Fetching pixel (${x},${y}) from contract ${CONTRACT_ID.slice(0,8)}...`);

    const pixel = await getPixelFromBlockchain(x, y);

    if (!pixel) {
      return NextResponse.json({
        success: true,
        pixel: null,
        message: 'Pixel not purchased',
        source: 'blockchain',
      });
    }

    // Also save to Redis if available
    if (REDIS_URL && REDIS_TOKEN) {
      await savePixelToRedis(pixel);
    }

    return NextResponse.json({
      success: true,
      pixel,
      source: 'blockchain',
    });
  } catch (error) {
    console.error('[Blockchain] GET error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch pixel',
      },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Sync multiple pixels from blockchain to Redis
// =============================================================================

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { coordinates } = body as { coordinates: Array<{ x: number; y: number }> };

    if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No coordinates provided' },
        { status: 400 }
      );
    }

    // Limit to prevent abuse
    if (coordinates.length > 100) {
      return NextResponse.json(
        { success: false, error: 'Maximum 100 coordinates per request' },
        { status: 400 }
      );
    }

    // Validate all coordinates upfront
    for (const { x, y } of coordinates) {
      const validation = validateCoordinates(x, y);
      if (!validation.valid) {
        return NextResponse.json(
          { success: false, error: `Invalid coordinate (${x},${y}): ${validation.error}` },
          { status: 400 }
        );
      }
    }

    console.log(`[Blockchain] Syncing ${coordinates.length} pixels from blockchain...`);

    const pixels: PixelData[] = [];
    const errors: string[] = [];

    // Fetch pixels in parallel (with concurrency limit)
    const BATCH_SIZE = 10;
    for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
      const batch = coordinates.slice(i, i + BATCH_SIZE);

      const results = await Promise.all(
        batch.map(async ({ x, y }) => {
          try {
            const pixel = await getPixelFromBlockchain(x, y);
            return { x, y, pixel, error: null };
          } catch (error) {
            return { x, y, pixel: null, error: String(error) };
          }
        })
      );

      for (const result of results) {
        if (result.pixel) {
          pixels.push(result.pixel);
        } else if (result.error) {
          errors.push(`(${result.x},${result.y}): ${result.error}`);
        }
      }

      // Small delay between batches
      if (i + BATCH_SIZE < coordinates.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    // Save to Redis
    let savedCount = 0;
    if (pixels.length > 0) {
      savedCount = await savePixelsToRedis(pixels);
    }

    return NextResponse.json({
      success: true,
      found: pixels.length,
      synced: savedCount,
      total: coordinates.length,
      pixels, // Return the pixels so client can update state
      errors: errors.length > 0 ? errors : undefined,
      source: 'blockchain',
    });
  } catch (error) {
    console.error('[Blockchain] POST error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Sync failed',
      },
      { status: 500 }
    );
  }
}
