# Vercel Deployment Setup Guide

## Quick Start

1. Connect your GitHub repository to Vercel
2. Set environment variables (see below)
3. Deploy!

---

## Step 1: Connect GitHub Repository

1. Go to [vercel.com](https://vercel.com)
2. Sign in with GitHub
3. Click "Add New Project"
4. Select `astro-wall` repository
5. Configure project settings:
   - **Framework:** Next.js (auto-detected)
   - **Root Directory:** `./frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next`
   - **Install Command:** `npm ci`

---

## Step 2: Environment Variables

### Testnet Configuration

Add these to Vercel Dashboard → Project Settings → Environment Variables:

```
NEXT_PUBLIC_STELLAR_NETWORK = testnet
NEXT_PUBLIC_STELLAR_RPC_URL = https://soroban-testnet.stellar.org
NEXT_PUBLIC_STELLAR_HORIZON_URL = https://horizon-testnet.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID = CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID = CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG
NEXT_PUBLIC_GRID_WIDTH = 1000
NEXT_PUBLIC_GRID_HEIGHT = 1000
NEXT_PUBLIC_ENABLE_RENTAL = true
NEXT_PUBLIC_ENABLE_MERGE = true
```

### Optional: Redis Caching (Server-side)

If using Upstash Redis for pixel caching:

```
UPSTASH_REDIS_REST_URL = https://[project-id].upstash.io
UPSTASH_REDIS_REST_TOKEN = [your-secure-token]
```

**Note:** These are server-side only (not exposed to clients)

### Optional: Image/IPFS Configuration

```
NEXT_PUBLIC_PINATA_GATEWAY = https://gateway.pinata.cloud
```

---

## Step 3: Configure Environments (Optional)

Create separate environments for different deployments:

### Production (mainnet - future)

```
NEXT_PUBLIC_STELLAR_NETWORK = mainnet
NEXT_PUBLIC_STELLAR_RPC_URL = https://soroban-mainnet.stellar.org
NEXT_PUBLIC_STELLAR_HORIZON_URL = https://horizon.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID = [MAINNET_CONTRACT_ID]
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID = [MAINNET_RENTAL_ID]
```

### Preview (testnet - current)

```
NEXT_PUBLIC_STELLAR_NETWORK = testnet
NEXT_PUBLIC_STELLAR_RPC_URL = https://soroban-testnet.stellar.org
NEXT_PUBLIC_STELLAR_HORIZON_URL = https://horizon-testnet.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID = CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID = CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG
```

---

## Step 4: Deploy

### First Deployment

1. In Vercel Dashboard, click "Deploy"
2. Watch the deployment progress
3. Once deployed, you'll get a preview URL: `https://astro-wall-xxx.vercel.app`
4. Test the application:
   - Open the preview URL
   - Connect your Freighter wallet
   - Test buying a pixel
   - Verify canvas renders correctly

### Subsequent Deployments

Simply push to the `main` branch:

```bash
git push origin main
```

Vercel will automatically:
1. Run GitHub Actions CI/CD
2. Build the frontend
3. Deploy to preview (automatic)
4. Deploy to production after approval (if configured)

---

## Vercel CLI (Advanced)

Deploy directly from terminal:

```bash
# Install Vercel CLI
npm install -g vercel

# Login to Vercel
vercel login

# Deploy current directory
cd frontend
vercel

# Deploy to production
vercel --prod
```

---

## Environment Variables Reference

### Required Variables

| Variable | Purpose | Example |
|----------|---------|---------|
| `NEXT_PUBLIC_STELLAR_NETWORK` | Network to connect to | `testnet` or `mainnet` |
| `NEXT_PUBLIC_STELLAR_RPC_URL` | Soroban RPC endpoint | `https://soroban-testnet.stellar.org` |
| `NEXT_PUBLIC_STELLAR_HORIZON_URL` | Horizon API endpoint | `https://horizon-testnet.stellar.org` |
| `NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID` | Core contract address | `CAYGGLFB7A2...` |
| `NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID` | Rental contract address | `CDBTB7W4...` |

### Optional Variables

| Variable | Purpose | Default |
|----------|---------|---------|
| `NEXT_PUBLIC_GRID_WIDTH` | Canvas width in pixels | 200 |
| `NEXT_PUBLIC_GRID_HEIGHT` | Canvas height in pixels | 200 |
| `NEXT_PUBLIC_ENABLE_RENTAL` | Enable rental feature | true |
| `NEXT_PUBLIC_ENABLE_MERGE` | Enable merge feature | true |
| `NEXT_PUBLIC_PINATA_GATEWAY` | IPFS gateway URL | gateway.pinata.cloud |

### Server-Side Variables (Not exposed to clients)

| Variable | Purpose |
|----------|---------|
| `UPSTASH_REDIS_REST_URL` | Redis cache endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Redis auth token |

---

## Troubleshooting

### Deployment Fails: "Cannot find NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID"

**Cause:** Missing environment variable

**Solution:**
1. Go to Vercel Dashboard → Project Settings → Environment Variables
2. Add the missing variable
3. Redeploy

### Deployment Succeeds but Site Shows "Contract validation failed"

**Cause:** Invalid or missing contract ID

**Solution:**
1. Verify contract IDs in Vercel env variables
2. Contract must start with 'C' and be 56 characters
3. Verify contract exists on the network

### Slow Initial Load (first request)

**Expected behavior:** First request to Vercel Edge Function takes longer

**Solution:** Use Vercel Analytics to monitor performance

### Redis Connection Error in Logs

**Cause:** `UPSTASH_REDIS_REST_URL` or token missing

**Solution (Option A):** Add Redis environment variables to Vercel

**Solution (Option B):** Remove Redis calls and use direct RPC (slower but works)

---

## Monitoring & Analytics

### Enable Vercel Analytics

1. Go to Vercel Dashboard → Project
2. Click "Analytics" tab
3. Enable Web Vitals tracking
4. Monitor:
   - Page load times
   - Core Web Vitals (LCP, FID, CLS)
   - Error rates

### Monitor Contract Calls

Add logs to `frontend/src/core/services/soroban.service.ts`:

```typescript
console.log('Contract call:', contractMethod, { args, result });
```

Logs appear in Vercel Function logs (Deployments → Runtime logs)

---

## Performance Optimization

### Vercel-Specific Settings

1. **Edge Functions:** Enable for ultra-fast API routes
2. **ISR (Incremental Static Regeneration):** For caching grid config
3. **Serverless Functions:** For pixel caching layer

### Next.js Optimization

1. **Image Optimization:** Already configured in `next.config.ts`
2. **Code Splitting:** Automatic per-route
3. **CSS Optimization:** Tailwind v4 purges unused styles

---

## Security Checklist

- [x] No `.env` files in repository (git-ignored)
- [x] GitHub Actions CI/CD validates secrets
- [x] Environment variables are project-specific
- [x] Redis token is server-side only
- [x] Contract IDs are public (safe to expose)
- [x] Network validation prevents testnet/mainnet confusion

---

## Switching Networks (Testnet ↔ Mainnet)

To switch from testnet to mainnet:

1. Update environment variables in Vercel:
   - `NEXT_PUBLIC_STELLAR_NETWORK = mainnet`
   - `NEXT_PUBLIC_STELLAR_RPC_URL = https://soroban-mainnet.stellar.org`
   - `NEXT_PUBLIC_STELLAR_HORIZON_URL = https://horizon.stellar.org`
   - Update contract IDs with mainnet addresses

2. Redeploy
3. Test thoroughly before going live

---

## Further Reading

- [Vercel Documentation](https://vercel.com/docs)
- [Next.js Deployment](https://nextjs.org/docs/deployment)
- [Stellar Network Documentation](https://developers.stellar.org)
- [Soroban Documentation](https://soroban.stellar.org/docs)

---

**Last Updated:** 2024-12-05
**Status:** Ready for deployment
