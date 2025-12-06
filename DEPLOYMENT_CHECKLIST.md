# Astro Wall - Production Deployment Checklist

Use this checklist before deploying to Vercel.

---

## Phase 1: Pre-Deployment Local Testing (30 minutes)

### Code Quality

- [ ] All TypeScript errors resolved
  ```bash
  cd frontend && npx tsc --noEmit
  ```

- [ ] ESLint passes without warnings
  ```bash
  cd frontend && npm run lint
  ```

- [ ] No console.log or debug code in production files

- [ ] Contracts build without warnings
  ```bash
  cd contracts && cargo clippy -- -D warnings
  cd contracts && cargo fmt --check
  ```

- [ ] All contract tests pass
  ```bash
  cd contracts && cargo test
  ```

### Configuration

- [ ] Environment variables are correct in `/frontend/src/core/config/env.ts`
  - Network: ✓ (testnet/mainnet validation)
  - Contract IDs: ✓ (C-prefix validation)
  - Grid dimensions: ✓ (1-1000 bounds)

- [ ] No `.env` or `.env.local` files in git
  ```bash
  git status | grep -E "\.env"
  # Should show nothing
  ```

- [ ] `.gitignore` protects all secrets
  - [ ] .env files listed
  - [ ] .vercel/ listed
  - [ ] Build outputs listed

- [ ] No hardcoded secrets in code
  ```bash
  grep -r "PRIVATE_KEY\|SECRET_KEY" --include="*.ts" --include="*.tsx"
  # Should return nothing
  ```

### Build & Performance

- [ ] Production build succeeds
  ```bash
  cd frontend && npm run build
  # No errors, warnings are acceptable
  ```

- [ ] Build artifacts are under 10MB
  ```bash
  du -sh frontend/.next/
  # Should be reasonable size
  ```

- [ ] Start server works
  ```bash
  cd frontend && npm start
  # Open http://localhost:3000
  ```

- [ ] No performance issues in development
  - [ ] Page loads in < 3 seconds
  - [ ] Canvas renders smoothly
  - [ ] No jank when scrolling/interacting

### Security

- [ ] No sensitive data in browser console
  - Open DevTools (F12)
  - Check Network tab: no keys/tokens in URLs
  - Check Storage tab: only public data cached

- [ ] No mixed content (HTTP on HTTPS site)
  - All external URLs use HTTPS
  - All API calls use HTTPS

- [ ] CORS headers correct for Soroban RPC
  - Soroban RPC allows cross-origin requests
  - Verify no CORS errors in console

---

## Phase 2: Vercel Setup (15 minutes)

### Create Vercel Project

- [ ] GitHub account connected to Vercel
- [ ] Repository imported to Vercel dashboard
- [ ] Root directory set to `/frontend`
- [ ] Framework auto-detected as Next.js
- [ ] Node version set to 20
- [ ] Build command: `npm run build`
- [ ] Install command: `npm ci`

### Configure Environment Variables

**Testnet Deployment:**

```
NEXT_PUBLIC_STELLAR_NETWORK = testnet
NEXT_PUBLIC_STELLAR_RPC_URL = https://soroban-testnet.stellar.org
NEXT_PUBLIC_STELLAR_HORIZON_URL = https://horizon-testnet.stellar.org
NEXT_PUBLIC_PIXEL_GRID_CORE_CONTRACT_ID = CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2
NEXT_PUBLIC_PIXEL_GRID_RENTAL_CONTRACT_ID = CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG
```

- [ ] All required env vars added
- [ ] No typos in variable names
- [ ] No trailing/leading spaces
- [ ] Values match your testnet deployment

**Optional Environment Variables:**

- [ ] `NEXT_PUBLIC_GRID_WIDTH` (optional, default: 200)
- [ ] `NEXT_PUBLIC_GRID_HEIGHT` (optional, default: 200)
- [ ] `NEXT_PUBLIC_ENABLE_RENTAL` (optional, default: true)
- [ ] `NEXT_PUBLIC_ENABLE_MERGE` (optional, default: true)
- [ ] `UPSTASH_REDIS_REST_URL` (optional, server-side only)
- [ ] `UPSTASH_REDIS_REST_TOKEN` (optional, server-side only)

### Verify Variables in Vercel

- [ ] Go to Project Settings → Environment Variables
- [ ] Count visible variables matches expected count
- [ ] No "undefined" or placeholder values

---

## Phase 3: Initial Deployment (10 minutes)

### Deploy

**Option A: GitHub Push (Automatic)**
```bash
git add .
git commit -m "chore: prepare for Vercel deployment"
git push origin main
```

- [ ] Push successful
- [ ] GitHub Actions workflow runs
- [ ] All CI checks pass (contracts, frontend, type sync, security)

**Option B: Vercel CLI (Manual)**
```bash
cd frontend
vercel --prod
```

- [ ] Deployment started
- [ ] No errors in logs

### Watch Deployment

- [ ] Go to Vercel Dashboard → Deployments
- [ ] Click latest deployment
- [ ] Monitor build logs in real-time
- [ ] Build completes successfully
- [ ] Deployment URL provided (e.g., `https://astro-wall-xxx.vercel.app`)

---

## Phase 4: Post-Deployment Verification (15 minutes)

### Check Deployment Status

- [ ] Vercel shows "Production" (green checkmark)
- [ ] Build time is reasonable (< 5 minutes)
- [ ] No build warnings or errors
- [ ] No runtime errors in logs

### Test in Browser

**Open the deployed site:**
```
https://your-deployment-url.vercel.app
```

**Verify page loads:**
- [ ] Page loads in < 3 seconds
- [ ] No 404 or 500 errors
- [ ] No console errors (F12 → Console tab)
- [ ] Logo and header render correctly
- [ ] Canvas container visible
- [ ] No layout shift or jank

### Test Functionality

**Wallet Connection:**
- [ ] Connect Freighter button works
- [ ] After clicking, Freighter popup appears
- [ ] Can approve connection request
- [ ] Wallet address displays after connection

**Network Validation:**
- [ ] Check Network tab (F12 → Network)
- [ ] See requests to `soroban-testnet.stellar.org`
- [ ] See requests to `horizon-testnet.stellar.org`
- [ ] No CORS errors

**Contract Interaction:**
- [ ] Grid config loads (visible in console)
- [ ] Get pixel calls succeed
- [ ] No "contract validation failed" errors

### Browser Console Check

Open DevTools (F12) → Console tab:

- [ ] No red error messages
- [ ] No warnings about missing variables
- [ ] Contract initialization messages appear
- [ ] Network calls log successfully

Example good output:
```
Grid config loaded: {width: 1000, height: 1000, ...}
Freighter connection successful
```

### Network Tab Check

Open DevTools (F12) → Network tab:

- [ ] All requests show status 200 or 304
- [ ] No failed requests (red)
- [ ] No CORS errors
- [ ] RPC calls complete quickly (< 5 seconds)

### Performance Check

Open DevTools (F12) → Lighthouse tab:

- [ ] Run audit
- [ ] Performance score > 75
- [ ] No critical issues

---

## Phase 5: Integration Testing (20 minutes)

### Test Full User Flow (if wallet has testnet XLM)

**Setup:**
- [ ] Have testnet account with XLM
- [ ] Use Friendbot: `curl "https://friendbot.stellar.org?addr=<ADDRESS>"`

**Pixel Purchase Flow:**
- [ ] Navigate to deployed site
- [ ] Connect wallet (Freighter → testnet)
- [ ] See canvas grid rendered
- [ ] Click on a pixel
- [ ] Modal opens showing pixel info
- [ ] See "Buy Pixel" button
- [ ] Click "Buy"
- [ ] Freighter prompts for signature
- [ ] After sign: Transaction pending state shows
- [ ] After confirmation: Success message
- [ ] Pixel ownership changes (if implemented)

### Test Error Handling

**Insufficient funds:**
- [ ] Close Freighter and disconnect
- [ ] Try to buy pixel without connecting
- [ ] See appropriate error message

**Wrong network:**
- [ ] Connect Freighter to mainnet
- [ ] See warning about network mismatch
- [ ] Cannot perform actions until on testnet

### Monitor Real-Time

- [ ] Check Vercel logs for errors
  - Go to Deployments → Runtime logs
- [ ] Check Function logs for any issues
- [ ] Monitor Soroban RPC response times

---

## Phase 6: Final Verification (10 minutes)

### Vercel Analytics

- [ ] Go to Vercel Dashboard → Analytics
- [ ] View Web Vitals data
- [ ] LCP (Largest Contentful Paint): < 2.5s
- [ ] FID (First Input Delay): < 100ms
- [ ] CLS (Cumulative Layout Shift): < 0.1

### DNS & SSL

- [ ] HTTPS certificate valid (padlock icon)
- [ ] No SSL warnings
- [ ] Custom domain configured (if applicable)

### Monitoring Setup

- [ ] Vercel notifications enabled
- [ ] Get alerts for failed deployments
- [ ] Get alerts for performance degradation

### Documentation Updated

- [ ] Update CLAUDE.md with deployment URL
- [ ] Update CLAUDE.md with testnet contract IDs
- [ ] Document any customizations made
- [ ] Note deployment date and version

---

## Phase 7: Post-Deployment Monitoring (First 24 hours)

### Hour 1 (Critical)

- [ ] Monitor error rates
  - [ ] 0 deployment errors
  - [ ] 0 build errors
  - [ ] Check Function logs for runtime errors

- [ ] Check user transactions
  - [ ] No failed buy_pixel calls
  - [ ] No contract validation errors
  - [ ] Transaction fees reasonable

- [ ] Performance metrics
  - [ ] Page load time stable
  - [ ] No timeouts or errors

### First Day

- [ ] Check analytics dashboard
  - [ ] Page views reasonable
  - [ ] No spike in errors
  - [ ] No failed transactions

- [ ] User feedback channels
  - [ ] Check Discord for issues
  - [ ] No critical bugs reported
  - [ ] Smooth user experience

- [ ] Contract interaction logs
  - [ ] View contract call success rate
  - [ ] Check for any validation errors
  - [ ] Monitor RPC response times

### First Week

- [ ] Review deployment stability
- [ ] Analyze usage patterns
- [ ] Document any issues found
- [ ] Plan improvements based on feedback

---

## Troubleshooting Guide

### Build Fails: "Cannot find module NEXT_PUBLIC_*"

**Steps:**
1. Check Vercel Environment Variables are set
2. Verify no typos in variable names
3. Try rebuilding in Vercel dashboard (⋯ → Redeploy)
4. Check GitHub Actions logs for errors

### Site Shows Blank Page

**Steps:**
1. Check browser console (F12 → Console)
2. Look for JavaScript errors
3. Check Network tab for failed requests
4. Verify environment variables are loaded
5. Check Vercel Function logs

### Contract Calls Fail

**Steps:**
1. Verify contract IDs in environment
2. Verify IDs start with 'C' and are correct length
3. Check contract exists on network
4. Verify RPC URL is correct
5. Check browser Network tab for RPC response

### Wallet Connection Fails

**Steps:**
1. Verify Freighter is installed
2. Check wallet is on correct network (testnet)
3. Verify app network matches wallet network
4. Check browser console for errors
5. Try disconnecting and reconnecting

### Slow Performance

**Steps:**
1. Check Lighthouse score
2. Monitor Vercel analytics
3. Check for slow RPC calls (Network tab)
4. Optimize images and assets
5. Consider CDN caching

---

## Rollback Plan

**If deployment breaks the site:**

1. DO NOT PANIC
2. Document the error (screenshot/logs)
3. Check Vercel deployments history
4. Click previous successful deployment
5. Click "Promote to Production"
6. Wait for redeploy (2-5 minutes)
7. Verify site works again
8. Investigate root cause

---

## Success Criteria

The deployment is successful when:

- [x] Vercel shows green checkmark (Production)
- [x] Site loads in < 3 seconds
- [x] No JavaScript errors in console
- [x] Wallet can connect
- [x] Contract calls succeed
- [x] Canvas renders
- [x] No CORS errors
- [x] Performance score > 75
- [x] Monitored for 1 hour with no critical errors

---

## Sign-Off

- [ ] All checks passed
- [ ] Team notified of deployment
- [ ] Monitoring enabled
- [ ] Rollback plan confirmed
- [ ] Ready for production ✅

---

**Deployment Date:** _______________
**Deployed By:** _______________
**Review By:** _______________
**Approved:** _______________

---

## Additional Resources

- [Vercel Deployment Docs](https://vercel.com/docs/deployments/overview)
- [Next.js Production Checklist](https://nextjs.org/docs/going-to-production)
- [Stellar Deployment Guide](https://developers.stellar.org/docs/build/deployment)
- [Soroban Contract Verification](https://soroban.stellar.org/docs/deploy-and-interact/deploying-contracts)

---

**Last Updated:** December 5, 2024
**Status:** READY TO USE
