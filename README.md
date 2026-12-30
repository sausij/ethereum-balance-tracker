# Ethereum balance tracker

A TypeScript prototype that watches new Ethereum blocks and records ETH and ERC-20 balance changes for each wallet involved.

## How it works

1. Listen for new blocks and fetch their transactions and receipts.
2. Pick out ERC-20 transfers and WETH deposits and withdrawals from the logs.
3. Fetch each wallet's balances as of the previous block.
4. Apply the token transfers and write the results to `output/<block>.json`.

RPC requests are batched and token details are cached to reduce network traffic.

## Run it

```sh
npm install
npm run dev
```

The RPC endpoints are set in `src/services` and may need replacing.

## Limitations

- Native ETH balances are approximate: gas costs are not deducted, and most internal transfers are missed.
- Amounts are stored as strings to avoid losing precision.
