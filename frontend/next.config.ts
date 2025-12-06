import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable Turbopack with empty config (Next.js 16+ default)
  turbopack: {},

  // ==========================================================================
  // Security Headers for Production
  // ==========================================================================
  async headers() {
    return [
      {
        // Apply to all routes
        source: '/:path*',
        headers: [
          // Prevent clickjacking
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Prevent MIME type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Enable XSS filter
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          // Control referrer information
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Permissions Policy (formerly Feature-Policy)
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
          // Strict Transport Security (HTTPS only)
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
        ],
      },
    ];
  },

  // ==========================================================================
  // Image Optimization
  // ==========================================================================
  images: {
    // Allow images from IPFS gateways
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'gateway.pinata.cloud',
        pathname: '/ipfs/**',
      },
      {
        protocol: 'https',
        hostname: '*.mypinata.cloud',
        pathname: '/ipfs/**',
      },
      {
        protocol: 'https',
        hostname: 'ipfs.io',
        pathname: '/ipfs/**',
      },
      {
        protocol: 'https',
        hostname: 'cloudflare-ipfs.com',
        pathname: '/ipfs/**',
      },
    ],
    // Optimize external images
    formats: ['image/avif', 'image/webp'],
  },

  // ==========================================================================
  // Production Optimizations
  // ==========================================================================

  // Enable React strict mode for catching issues
  reactStrictMode: true,

  // Compress responses
  compress: true,

  // Generate source maps in production for debugging
  productionBrowserSourceMaps: false,

  // Optimize for production builds
  poweredByHeader: false, // Remove X-Powered-By header

  // ==========================================================================
  // Experimental Features
  // ==========================================================================
  experimental: {
    // Optimize package imports for smaller bundles
    optimizePackageImports: [
      '@stellar/stellar-sdk',
      '@stellar/freighter-api',
      '@creit.tech/stellar-wallets-kit',
      'react-image-crop',
      'multiformats',
    ],
  },

  // ==========================================================================
  // Webpack Configuration
  // ==========================================================================
  webpack: (config, { isServer }) => {
    // Handle WebAssembly for Stellar SDK
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };

    // Fallback for node modules in browser
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
      };
    }

    return config;
  },
};

export default nextConfig;
