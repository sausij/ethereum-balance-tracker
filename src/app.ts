import batchProvider from "./services/batchProvider";
import tokenCache from "./services/tokenCache";
import rpcProvider from "./services/wsProvider";
import { BalanceChangeEvent } from "./types";
import {
  filterLogs,
  parseBalanceChanges,
  parseTokenTransfers,
  saveToJson,
} from "./utils";
import { BalanceStore } from "./BalanceStore";

rpcProvider.on("block", async (blockNumber: number) => {
  try {
    const block = await rpcProvider.getBlockWithTransactions(blockNumber);

    const receipts = await Promise.all(
      block.transactions.map((tx) => {
        return batchProvider.getTransactionReceipt(tx.hash);
      })
    );

    const { wrappedTxData, addresses, tokenAccounts } = filterLogs(
      receipts,
      block.transactions
    );

    const balanceStore = new BalanceStore();

    await balanceStore.fetchNativeBalances(addresses, blockNumber);
    await tokenCache.processAddresses(tokenAccounts);
    await balanceStore.fetchTokenAccountBalances(tokenAccounts, blockNumber);

    const sortedReceipts = receipts.sort(
      (a, b) => b.transactionIndex - a.transactionIndex
    );

    const balanceChanges: Array<BalanceChangeEvent> = [];

    sortedReceipts.map(({ transactionHash: hash }) => {
      const { receipt, response } = wrappedTxData[hash];
      if (!receipt) {
        return;
      }
      const { from, to } = receipt;
      const { value: txValue } = response;
      const uniqueAddresses = new Set<string>();
      uniqueAddresses.add(from);
      uniqueAddresses.add(to);

      const { tokenChanges, innerEthTransfers } = parseTokenTransfers(
        balanceStore,
        receipt.logs
      );
      Object.keys(tokenChanges).forEach(
        uniqueAddresses.add.bind(uniqueAddresses)
      );

      const changes = parseBalanceChanges(
        uniqueAddresses,
        balanceStore,
        receipt,
        tokenChanges,
        innerEthTransfers,
        txValue
      );
      balanceChanges.push(...changes);
    });

    //Temporarily output to JSON file for debugging
    saveToJson(balanceChanges, blockNumber);
  } catch (e) {
    console.error(`Failed to process block ${blockNumber}`, e);
  }
});
