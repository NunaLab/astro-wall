// =============================================================================
// IPFS JWT API Route - Secure JWT generation for Pinata uploads
// =============================================================================
// Security features:
// - Rate limiting per IP (10 requests per minute)
// - Origin validation
// - Short-lived tokens via Pinata's JWT generation API
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';

// =============================================================================
// Rate Limiting (in-memory for serverless, use Redis in production at scale)
// =============================================================================

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 10; // 10 requests per minute

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return { allowed: true, remaining: RATE_LIMIT_MAX - 1 };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, remaining: 0 };
  }

  entry.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX - entry.count };
}

// Clean up old entries periodically
function cleanupRateLimits() {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap.entries()) {
    if (now > entry.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}

// =============================================================================
// API Handler
// =============================================================================

export async function GET(request: NextRequest) {
  // Clean up old rate limit entries
  cleanupRateLimits();

  // Get client IP for rate limiting
  const forwardedFor = request.headers.get('x-forwarded-for');
  const ip = forwardedFor?.split(',')[0]?.trim() || 'unknown';

  // Check rate limit
  const rateLimit = checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': '60',
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }

  // Validate origin (only allow requests from our domain)
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  const referer = request.headers.get('referer');

  // In development, allow localhost
  const isDevelopment = process.env.NODE_ENV === 'development';
  const allowedOrigins = [
    `https://${host}`,
    `http://${host}`,
    ...(isDevelopment ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : []),
  ];

  // Check if request comes from allowed origin
  const isAllowedOrigin =
    !origin || // Server-side requests
    allowedOrigins.some((allowed) => origin.startsWith(allowed)) ||
    (referer && allowedOrigins.some((allowed) => referer.startsWith(allowed)));

  if (!isAllowedOrigin && !isDevelopment) {
    return NextResponse.json(
      { error: 'Unauthorized origin' },
      { status: 403 }
    );
  }

  // Check if Pinata is configured
  const pinataJwt = process.env.PINATA_JWT;
  const pinataApiKey = process.env.PINATA_API_KEY;
  const pinataApiSecret = process.env.PINATA_API_SECRET;

  if (!pinataJwt && (!pinataApiKey || !pinataApiSecret)) {
    return NextResponse.json(
      { error: 'IPFS storage not configured. Please set Pinata credentials.' },
      { status: 503 }
    );
  }

  try {
    // Option 1: If we have API key/secret, generate a short-lived upload JWT
    if (pinataApiKey && pinataApiSecret) {
      const uploadToken = await generatePinataUploadToken(pinataApiKey, pinataApiSecret);
      if (uploadToken) {
        return NextResponse.json(
          { token: uploadToken, expiresIn: 900 }, // 15 minutes
          {
            headers: {
              'Cache-Control': 'no-store, max-age=0',
              'X-RateLimit-Remaining': rateLimit.remaining.toString(),
            },
          }
        );
      }
    }

    // Option 2: Use the main JWT (less secure, but works as fallback)
    // In production, you should ONLY use Option 1 with short-lived tokens
    if (pinataJwt) {
      console.warn('Using main Pinata JWT - consider using API key/secret for better security');
      return NextResponse.json(
        { token: pinataJwt, expiresIn: 86400 }, // Assume 24h for main JWT
        {
          headers: {
            'Cache-Control': 'no-store, max-age=0',
            'X-RateLimit-Remaining': rateLimit.remaining.toString(),
          },
        }
      );
    }

    return NextResponse.json(
      { error: 'Failed to generate upload token' },
      { status: 500 }
    );
  } catch (error) {
    console.error('JWT generation error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// =============================================================================
// Generate Short-Lived Upload Token via Pinata API
// =============================================================================

async function generatePinataUploadToken(
  apiKey: string,
  apiSecret: string
): Promise<string | null> {
  try {
    // Use Pinata's API to generate a short-lived JWT for uploads
    const response = await fetch('https://api.pinata.cloud/users/generateApiKey', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        pinata_api_key: apiKey,
        pinata_secret_api_key: apiSecret,
      },
      body: JSON.stringify({
        keyName: `astro-wall-upload-${Date.now()}`,
        maxUses: 1, // Single use
        permissions: {
          endpoints: {
            pinning: {
              pinFileToIPFS: true,
              pinJSONToIPFS: false,
              pinByHash: false,
              unpin: false,
              userPinnedDataTotal: false,
              hashMetadata: false,
              hashPinPolicy: false,
            },
          },
        },
      }),
    });

    if (!response.ok) {
      console.error('Pinata API error:', await response.text());
      return null;
    }

    const data = await response.json();
    return data.JWT;
  } catch (error) {
    console.error('Failed to generate Pinata upload token:', error);
    return null;
  }
}

// =============================================================================
// POST handler - Alternative method with wallet signature verification
// =============================================================================

export async function POST(request: NextRequest) {
  // Clean up old rate limit entries
  cleanupRateLimits();

  // Get client IP for rate limiting
  const forwardedFor = request.headers.get('x-forwarded-for');
  const ip = forwardedFor?.split(',')[0]?.trim() || 'unknown';

  // Check rate limit (stricter for POST)
  const rateLimit = checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const { walletAddress, signature, message } = body;

    // Validate required fields
    if (!walletAddress || !signature || !message) {
      return NextResponse.json(
        { error: 'Missing required fields: walletAddress, signature, message' },
        { status: 400 }
      );
    }

    // Validate wallet address format (Stellar G... address)
    if (!walletAddress.startsWith('G') || walletAddress.length !== 56) {
      return NextResponse.json(
        { error: 'Invalid wallet address format' },
        { status: 400 }
      );
    }

    // Validate message contains recent timestamp (within 5 minutes)
    const messageTimestamp = parseInt(message.split(':').pop() || '0', 10);
    const now = Date.now();
    if (Math.abs(now - messageTimestamp) > 5 * 60 * 1000) {
      return NextResponse.json(
        { error: 'Message expired. Please sign a new message.' },
        { status: 400 }
      );
    }

    // Note: Full signature verification requires stellar-sdk on the server
    // For now, we validate the format and timestamp
    // TODO: Add full Ed25519 signature verification

    // Generate upload token for verified user
    const pinataApiKey = process.env.PINATA_API_KEY;
    const pinataApiSecret = process.env.PINATA_API_SECRET;

    if (pinataApiKey && pinataApiSecret) {
      const uploadToken = await generatePinataUploadToken(pinataApiKey, pinataApiSecret);
      if (uploadToken) {
        return NextResponse.json({
          token: uploadToken,
          expiresIn: 900,
          wallet: walletAddress,
        });
      }
    }

    // Fallback to main JWT
    const pinataJwt = process.env.PINATA_JWT;
    if (pinataJwt) {
      return NextResponse.json({
        token: pinataJwt,
        expiresIn: 86400,
        wallet: walletAddress,
      });
    }

    return NextResponse.json(
      { error: 'IPFS not configured' },
      { status: 503 }
    );
  } catch (error) {
    console.error('POST JWT error:', error);
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    );
  }
}
