---
description: Build and verify the Next.js frontend
allowed-tools: Bash,Read,Grep
---

# Build Frontend

Building the Astro Wall Next.js frontend for production.

## Build Steps
```bash
cd /Users/munay/dev/astro-wall/frontend
npm run build
```

## Verification Checklist
1. TypeScript compilation passes
2. No ESLint errors
3. All pages generate successfully
4. Environment variables are set

## Common Issues
- Missing env vars: Check `.env.local`
- Type errors: Run `npm run type-check`
- Import errors: Check path aliases in `tsconfig.json`

Let me build and verify the frontend.
