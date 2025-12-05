---
description: Deploy Soroban contracts to testnet or mainnet
allowed-tools: Bash,Read,Write,Edit
---

# Deploy Contracts

I will help you deploy the Astro Wall smart contracts to Stellar.

## Pre-deployment Checklist
1. Verify contracts compile without errors
2. Run all contract tests
3. Check deployment script exists
4. Verify target network (testnet/mainnet)

## Deployment Steps

### For Testnet
```bash
cd /Users/munay/dev/astro-wall
./scripts/deploy.sh
```

### For Mainnet (manual process)
1. Ensure you have funded mainnet account
2. Update scripts/deploy.sh with mainnet RPC URL
3. Deploy with caution - transactions are irreversible

## Post-deployment
- Update `.env.local` with new contract IDs
- Verify contracts are initialized
- Test basic operations (get_grid_config)

Shall I proceed with deployment to $ARGUMENTS?
