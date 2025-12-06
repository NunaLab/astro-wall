// =============================================================================
// Upstash Redis Configuration
// Provides scalable, free caching for pixel data
// =============================================================================

import { Redis } from '@upstash/redis';

// Redis client singleton (server-side only)
let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!url || !token) {
      throw new Error('Missing Upstash Redis configuration. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN');
    }

    redis = new Redis({
      url,
      token,
    });
  }

  return redis;
}

// Redis key patterns
export const REDIS_KEYS = {
  // Hash containing all pixels: { "x,y": pixelJSON }
  PIXELS_HASH: 'astrowall:pixels',

  // Grid config
  GRID_CONFIG: 'astrowall:config',

  // Last sync timestamp
  LAST_SYNC: 'astrowall:last_sync',

  // Individual pixel key (for quick access)
  pixel: (x: number, y: number) => `astrowall:pixel:${x},${y}`,
} as const;

// Cache TTL (5 minutes)
export const CACHE_TTL_SECONDS = 300;
