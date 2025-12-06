---
description: Simulate transaction before execution
allowed-tools: Bash,Read,WebFetch
---

# Simulate Soroban Transaction

Simulating a transaction to verify it will succeed and estimate costs before execution.

## Arguments

$ARGUMENTS should specify the transaction type and parameters:
- `buy_pixel x y` - Simulate buying pixel at coordinates
- `set_color x y color` - Simulate setting pixel color
- `get_pixel x y` - Read pixel data (no cost)

## What I'll Check

1. **Transaction validity** - Will it succeed?
2. **Gas estimation** - CPU and memory limits
3. **Storage costs** - Data storage fees
4. **Total XLM cost** - Estimated transaction fee
5. **Potential errors** - What could go wrong?

## Simulation Script

```javascript
const { rpc, Contract, TransactionBuilder, Account, Networks, scValToNative } = require('@stellar/stellar-sdk');

async function simulate() {
  const server = new rpc.Server('https://soroban-testnet.stellar.org');
  const contract = new Contract('CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2');

  // Build transaction
  const account = new Account('GAAA...', '0');
  const tx = new TransactionBuilder(account, {
    fee: '100000',
    networkPassphrase: Networks.TESTNET
  })
    .addOperation(contract.call('METHOD', ...args))
    .setTimeout(30)
    .build();

  // Simulate
  const sim = await server.simulateTransaction(tx);
  console.log('Result:', sim);
}
```

## Important Notes

- Simulation is READ-ONLY - no state changes
- Costs are estimates, actual may vary slightly
- Network congestion affects fees
- Always simulate before executing

Let me simulate the requested transaction.
