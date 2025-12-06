# Astro Wall - Deployment Checklist

> Use this checklist before ANY deployment to testnet or mainnet.

## Pre-Deployment Validation

### Code Quality
- [ ] All contract tests pass: `cd contracts && cargo test`
- [ ] No Clippy warnings: `cargo clippy -- -D warnings`
- [ ] Rust formatted: `cargo fmt --check`
- [ ] Frontend builds: `cd frontend && npm run build`
- [ ] TypeScript passes: `npx tsc --noEmit`
- [ ] ESLint passes: `npm run lint`

### Type Synchronization
- [ ] Run `/validate-sync` command
- [ ] `types.ts` matches Rust struct definitions
- [ ] All contract functions have TypeScript wrappers
- [ ] Error codes mapped correctly

### Security Checks
- [ ] Run `/audit-deps` command
- [ ] No critical vulnerabilities in npm audit
- [ ] No hardcoded private keys or secrets
- [ ] `.env.local` is gitignored
- [ ] Contract access control verified

### Documentation
- [ ] CLAUDE.md updated with any changes
- [ ] Contract changes documented
- [ ] API changes documented
- [ ] Breaking changes noted

---

## Testnet Deployment

### Prerequisites
- [ ] Testnet deployer account funded (Friendbot)
- [ ] `STELLAR_NETWORK=testnet` in environment
- [ ] Soroban CLI installed and configured

### Deployment Steps

```bash
# 1. Build contracts
cd /Users/munay/dev/astro-wall/contracts
cargo build --release --target wasm32-unknown-unknown

# 2. Deploy core contract
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/pixel_grid_core.wasm \
  --source $DEPLOYER_SECRET \
  --network testnet

# 3. Note the contract ID and initialize
stellar contract invoke \
  --id <NEW_CONTRACT_ID> \
  --source $DEPLOYER_SECRET \
  --network testnet \
  -- initialize \
  --admin $ADMIN_ADDRESS \
  --width 1000 \
  --height 1000 \
  --default_color 1710638 \
  --base_price 10000000

# 4. Deploy rental contract
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/pixel_grid_rental.wasm \
  --source $DEPLOYER_SECRET \
  --network testnet

# 5. Initialize rental contract
stellar contract invoke \
  --id <RENTAL_CONTRACT_ID> \
  --source $DEPLOYER_SECRET \
  --network testnet \
  -- initialize \
  --core_contract <CORE_CONTRACT_ID>
```

### Post-Deployment Verification
- [ ] Update `.env.local` with new contract IDs
- [ ] Run `/check-contract` to verify response
- [ ] Test `get_grid_config` returns expected values
- [ ] Test `buy_pixel` with test account
- [ ] Test `set_color` on owned pixel
- [ ] Verify events are emitted correctly

### Frontend Deployment (Testnet)
- [ ] Update contract IDs in `.env.local`
- [ ] Build frontend: `npm run build`
- [ ] Deploy to staging environment
- [ ] Test full user flow in browser
- [ ] Verify wallet connection works
- [ ] Test transaction signing

---

## Mainnet Deployment

### CRITICAL WARNINGS
> **DO NOT PROCEED** unless ALL of the following are true:
> - Testnet deployment has been live for at least 1 week
> - No critical bugs found in testnet testing
> - Security audit completed (if budget allows)
> - Team has reviewed and approved deployment
> - Rollback plan is documented

### Prerequisites
- [ ] Mainnet deployer account funded with XLM
- [ ] Backup of deployer private key secured
- [ ] Team notified of deployment window
- [ ] Monitoring alerts configured
- [ ] Rollback plan documented

### Pre-Mainnet Checklist
- [ ] All testnet tests passing
- [ ] No open critical issues
- [ ] Contract code is FINAL (no more changes planned)
- [ ] Frontend tested with mainnet wallet config
- [ ] Gas estimates verified on testnet

### Deployment Steps

```bash
# 1. VERIFY NETWORK (CRITICAL!)
echo "Deploying to: MAINNET"
echo "This action is IRREVERSIBLE"
echo "Press Ctrl+C to cancel, Enter to continue"
read

# 2. Build contracts (same as testnet)
cd /Users/munay/dev/astro-wall/contracts
cargo build --release --target wasm32-unknown-unknown

# 3. Deploy to mainnet
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/pixel_grid_core.wasm \
  --source $MAINNET_DEPLOYER_SECRET \
  --network mainnet

# 4. Initialize with mainnet parameters
stellar contract invoke \
  --id <MAINNET_CONTRACT_ID> \
  --source $MAINNET_DEPLOYER_SECRET \
  --network mainnet \
  -- initialize \
  --admin $MAINNET_ADMIN_ADDRESS \
  --width 1000 \
  --height 1000 \
  --default_color 1710638 \
  --base_price 10000000

# 5. IMMEDIATELY verify
stellar contract invoke \
  --id <MAINNET_CONTRACT_ID> \
  --network mainnet \
  -- get_grid_config
```

### Post-Mainnet Checklist
- [ ] Contract verified responding correctly
- [ ] Update `.env.local` for production
- [ ] Update CLAUDE.md with mainnet contract IDs
- [ ] Deploy frontend to production
- [ ] Verify production frontend works
- [ ] Monitor transactions for first hour
- [ ] Check for any error reports
- [ ] Announce launch to community

---

## Rollback Plan

### If Mainnet Deployment Fails

1. **Do NOT panic** - Take a breath
2. **Document the error** - Screenshot/copy all error messages
3. **Do NOT retry** without understanding the issue
4. **Contact team** - Get another set of eyes

### If Contract Has Bug After Deploy

Soroban contracts are **immutable once deployed**. Options:

1. **Minor bug**: Document workaround, plan upgrade contract
2. **Critical bug**:
   - Deploy new contract with fix
   - Migrate users to new contract
   - Update frontend to use new contract
   - Mark old contract as deprecated

### If Frontend Has Bug

1. Rollback to previous deployment
2. Fix bug locally
3. Re-test thoroughly
4. Re-deploy

---

## Emergency Contacts

| Role | Action |
|------|--------|
| Contract issue | Check Stellar Discord #soroban |
| RPC issues | Check status.stellar.org |
| Frontend issue | Check Vercel/hosting status |

---

## Post-Deployment Monitoring

### First Hour
- [ ] Watch transaction success rate
- [ ] Monitor RPC response times
- [ ] Check for user error reports
- [ ] Verify pixel purchases working

### First Day
- [ ] Review all transactions
- [ ] Check gas costs are as expected
- [ ] Monitor user feedback channels
- [ ] Verify no unexpected contract behavior

### First Week
- [ ] Analyze usage patterns
- [ ] Document any issues found
- [ ] Plan improvements based on feedback
- [ ] Update documentation with lessons learned
