---
description: Verify deployed contract is responding
allowed-tools: Bash,Read
---

# Check Contract Status

Verifying the deployed Astro Wall contracts are responding correctly.

## Contracts to Check
- **PixelGridCore**: `CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2`
- **PixelGridRental**: `CDBTB7W4LLLJCBKFQ6BSAKQVG3QOHU6D55TEWQXVGSPEWRLMWF3V4GMG`

## Verification Script
```bash
cd /Users/munay/dev/astro-wall/frontend
node -e "
const { rpc, Contract, TransactionBuilder, Account, Networks, scValToNative } = require('@stellar/stellar-sdk');
const CONTRACT_ID = 'CAYGGLFB7A2MBGZ7D4OU5SZWWKN6WMR4K2ARQMWLQLPX7Z6OZTOQO2U2';
async function test() {
  const server = new rpc.Server('https://soroban-testnet.stellar.org');
  const contract = new Contract(CONTRACT_ID);
  const account = new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF', '0');
  const tx = new TransactionBuilder(account, { fee: '100000', networkPassphrase: Networks.TESTNET })
    .addOperation(contract.call('get_grid_config'))
    .setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (sim.result?.retval) {
    console.log('Grid Config:', JSON.stringify(scValToNative(sim.result.retval), (k,v) => typeof v === 'bigint' ? v.toString() : v, 2));
  }
}
test().catch(console.error);
"
```

Let me verify the contract status.
