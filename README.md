# Ethereum Fungible Transaction Ingestion

## How to run:

```
yarn install
yarn dev
```

## Notes

Using the number type for representing the balances caused issues even after converting from base units => decimals, so I have elected to use strings instead.

I think it is also worth stating that the approach here was to reduce RPC calls as much as possible - as a result there are several shortcomings - a major one being that internal transactions will not be caught in most cases.

Another design option would've been to make balance requests for block n, and n-1, but this would result in more rpc requests which goes against the grain of this imp...
