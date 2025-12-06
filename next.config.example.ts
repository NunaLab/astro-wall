/**
 * RECOMMENDED Next.js Configuration for Production
 *
 * This is an example of production-ready configuration with:
 * - Security headers
 * - Image optimization
 * - Performance settings
 * - IPFS/Pinata integration
 *
 * To use: Copy to frontend/next.config.ts and update as needed
 */

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ==========================================================================
  // IMAGE OPTIMIZATION
  // ==========================================================================
  images: {
    // Support modern image formats
    formats: ['image/avif', 'image/webp'],

    // Cache optimized images for 1 year
    minimumCacheTTL: 31536000,

    // Pinata IPFS gateway for pixel images
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'gateway.pinata.cloud',
        pathname: '/ipfs/**',
      },
      {
        protocol: 'https',
        hostname: '*.pinata.cloud',
        pathname: '/ipfs/**',
      },
      {
        protocol: 'https',
        hostname: 'ipfs.io',
        pathname: '/ipfs/**',
      },
    ],
  },

  // ==========================================================================
  // SECURITY HEADERS
  // ==========================================================================
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Prevent MIME-type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },

          // Prevent clickjacking
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },

          // Enable XSS protection
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },

          // Strict referrer policy
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },

          // Disable unnecessary browser features
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(), microphone=(), camera=()',
          },

          // Cache static assets aggressively
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },

      // API routes should not be cached
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
    ];
  },

  // ==========================================================================
  // REDIRECTS & REWRITES
  // ==========================================================================
  async redirects() {
    return [
      // Redirect www to non-www
      {
        source: '/:path*',
        destination: '/:path*',
        permanent: false,
      },
    ];
  },

  // ==========================================================================
  // MIDDLEWARE
  // ==========================================================================
  // Use next.config.js middleware for static site generation optimizations
  // For dynamic middleware, use middleware.ts in the app directory

  // ==========================================================================
  // BUILD & PERFORMANCE
  // ==========================================================================

  // Use SWC for minification (faster than Terser)
  swcMinify: true,

  // Enable strict React mode in development (catches bugs)
  reactStrictMode: true,

  // Bundle analysis (useful for optimization)
  // webpack: (config, { isServer }) => { ... }

  // ==========================================================================
  // VERCEL-SPECIFIC
  // ==========================================================================

  // Optimize for Vercel Edge Network
  experimental: {
    // Enable partial pre-rendering for ISR
    ppr: true,

    // Dynamic IO for better performance
    dynamicIO: true,
  },

  // ==========================================================================
  // ENVIRONMENT VARIABLES
  // ==========================================================================
  // All NEXT_PUBLIC_* variables are automatically exposed to client
  // Private variables (without NEXT_PUBLIC_) are server-only
  // See: src/core/config/env.ts for validation

  // ==========================================================================
  // DEVELOPMENT
  // ==========================================================================

  // Generate source maps in development for better debugging
  productionBrowserSourceMaps: false, // Disable in production for security
};

export default nextConfig;
