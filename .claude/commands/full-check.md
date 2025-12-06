---
description: Run complete project validation
allowed-tools: Bash,Read,Grep
---

# Full Project Validation

Running complete validation pipeline for Astro Wall before deployment.

## Validation Pipeline

### 1. Contract Validation
```bash
cd /Users/munay/dev/astro-wall/contracts
cargo fmt --check
cargo clippy -- -D warnings
cargo test
cargo build --release --target wasm32-unknown-unknown
```

### 2. Frontend Validation
```bash
cd /Users/munay/dev/astro-wall/frontend
npm run lint
npx tsc --noEmit
npm run build
```

### 3. Type Synchronization
- Compare Rust structs with TypeScript interfaces
- Verify all contract types are exported
- Check for missing or extra fields

### 4. Security Checks
```bash
cd /Users/munay/dev/astro-wall/frontend
npm audit --audit-level=high
```

### 5. Environment Validation
- Check required env vars are documented
- Verify contract IDs match deployed contracts
- Confirm network configuration

## Expected Results

| Check | Expected |
|-------|----------|
| Rust format | No changes needed |
| Clippy | No warnings |
| Contract tests | All pass |
| WASM build | Successful |
| ESLint | No errors |
| TypeScript | No errors |
| Next.js build | Successful |
| npm audit | No high/critical |

## Failure Handling

If any check fails:
1. Report the specific failure
2. Suggest fix if possible
3. Do NOT proceed to deployment
4. Create TODO for fixing issues

Let me run the full validation now.
