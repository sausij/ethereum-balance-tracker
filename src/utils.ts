import { BigNumber, Contract } from "ethers";
import { formatUnits } from "ethers/lib/utils";

import {
  TransactionReceipt,
  Log,
  TransactionResponse,
  JsonRpcBatchProvider,
} from "@ethersproject/providers";
import { BalanceStore } from "./BalanceStore";
import {
  BalanceChangeEvent,
  BlockchainType,
  Dictionary,
  TokenChange,
  WrappedTxData,
} from "./types";
import tokenCache from "./services/tokenCache";
import {
  erc20Abi,
  erc20TransferTopic,
  nullAddress,
  wethAddress,
  wethDepositTopic,
  wethWithdrawTopic,
} from "./constants";
import { writeFile } from "fs";

export const stripAddressPadding = (logTopic: string) =>
  logTopic.replace("0x000000000000000000000000", "0x");

export const toNumber = (bigNum: BigNumber, decimals = 18) =>
  formatUnits(bigNum, decimals);

export const parseLog = (log: Log) => {
  let fromAddress = "";
  let toAddress = "";
  switch (log.topics[0]) {
    case wethDepositTopic:
      toAddress = stripAddressPadding(log.topics[1]);
      fromAddress = nullAddress;
      break;
    case wethWithdrawTopic:
      toAddress = nullAddress;
      fromAddress = stripAddressPadding(log.topics[1]);
      break;
    default:
      fromAddress = stripAddressPadding(log.topics[1]);
      toAddress = stripAddressPadding(log.topics[2]);
  }
  const topic0 = log.topics[0];
  if (topic0 === wethDepositTopic) {
  } else if (topic0 === wethWithdrawTopic) {
  }

  const value = BigNumber.from(log.data);
  const contractAddress = log.address;

  return { value, toAddress, fromAddress, contractAddress };
};

export const getErc20Instance = (
  tokenAddress: string,
  provider: JsonRpcBatchProvider
) => new Contract(tokenAddress, erc20Abi, provider);

export const parseTokenTransfers = (
  balanceStore: BalanceStore,
  logs: Log[]
) => {
  const tokenChanges: { [key: string]: TokenChange[] } = {};
  //TODO: In future I would use traces for this to find the inner transfers using opcodes...
  const innerEthTransfers: Dictionary<{ in: BigNumber; out: BigNumber }> = {};

  logs.map((log) => {
    const { contractAddress, toAddress, fromAddress, value } = parseLog(log);
    if (contractAddress === wethAddress && toAddress === nullAddress) {
      const alreadyCounted = innerEthTransfers[fromAddress];

      innerEthTransfers[fromAddress] =
        alreadyCounted !== undefined
          ? { in: value.add(alreadyCounted.in), out: alreadyCounted.out }
          : { in: value, out: BigNumber.from(0) };
    }
    const postBalanceSender = balanceStore
      .getBalance({
        address: fromAddress,
        contractAddress,
      })
      .sub(value);
    const postBalanceRecipient = balanceStore
      .getBalance({
        address: toAddress,
        contractAddress,
      })
      .add(value);

    const { mint, decimals, symbol } = tokenCache.get(contractAddress)!!;

    const toChange = {
      mint,
      symbol,
      preAmount: toNumber(
        balanceStore.getBalance({
          address: toAddress,
          contractAddress,
        }),
        decimals
      ),
      postAmount: toNumber(postBalanceRecipient, decimals),
    };

    const fromChange = {
      mint,
      symbol,
      preAmount: toNumber(
        balanceStore.getBalance({
          address: fromAddress,
          contractAddress,
        }),
        decimals
      ),
      postAmount: toNumber(postBalanceSender, decimals),
    };

    if (tokenChanges[toAddress]) {
      tokenChanges[toAddress].push(toChange);
    } else {
      tokenChanges[toAddress] = [toChange];
    }

    if (tokenChanges[fromAddress]) {
      tokenChanges[fromAddress].push(fromChange);
    } else {
      tokenChanges[fromAddress] = [fromChange];
    }

    balanceStore.addToBalance({
      address: toAddress,
      contractAddress,
      amount: value,
    });

    balanceStore.subFromBalance({
      address: fromAddress,
      contractAddress,
      amount: value,
    });
  });

  return { tokenChanges, innerEthTransfers };
};

export const parseBalanceChanges = (
  uniqueAddresses: Set<string>,
  balanceStore: BalanceStore,
  receipt: TransactionReceipt,
  tokenMovementDictionary: Dictionary<TokenChange[]>,
  innerEthTransactions: Dictionary<{ in: BigNumber; out: BigNumber }>,
  value: BigNumber
) => {
  const { from, to, effectiveGasPrice, gasUsed, blockNumber, transactionHash } =
    receipt;
  const transactionCost = toNumber(gasUsed.mul(effectiveGasPrice));
  const balanceChanges: Array<BalanceChangeEvent> = [];
  Array.from(uniqueAddresses.values()).map((address) => {
    const innerMovements = innerEthTransactions[address];

    let currentNativeBalance = toNumber(
      innerMovements !== undefined
        ? balanceStore
            .getBalance({ address })
            .sub(innerMovements.out)
            .add(innerMovements.in)
        : balanceStore.getBalance({ address })
    );
    let previousNativeBalance = balanceStore.getBalance({ address });
    if (address === from) {
      previousNativeBalance = previousNativeBalance.add(value);
    } else if (address === to) {
      previousNativeBalance = previousNativeBalance.sub(value);
    }
    const balanceChange: BalanceChangeEvent = {
      currencyString: "Ethereum",
      accountAddress: address,
      accountAddressBlockchain: BlockchainType.Ethereum,
      currentNativeBalance,
      previousNativeBalance: toNumber(previousNativeBalance),
      transactionCost,
      sequenceNumber: blockNumber,
      changeSignature: transactionHash,
      tokenChanges: tokenMovementDictionary[address] || [],
    };
    balanceChanges.push(balanceChange);
  });
  return balanceChanges;
};

export const isParsableLog = (log: Log) => {
  const length = log.topics.length;
  switch (log.topics[0]) {
    case wethDepositTopic:
      return true;
    case wethWithdrawTopic:
      return true;
    case erc20TransferTopic:
      return length === 3;
    default:
      return false;
  }
};

export const filterLogs = (
  receipts: TransactionReceipt[],
  transactions: TransactionResponse[]
) => {
  const wrappedTxData: Dictionary<WrappedTxData> = {};
  const addresses = new Set<string>();
  const tokenAccounts = new Set<string>();

  receipts.forEach((receipt, index) => {
    try {
      addresses.add(receipt.to);
      addresses.add(receipt.from);
      const logs: Array<Log> = [];
      receipt.logs.forEach((log) => {
        if (isParsableLog(log)) {
          const { contractAddress, toAddress, fromAddress } = parseLog(log);
          addresses.add(fromAddress);
          addresses.add(toAddress);
          tokenAccounts.add(`${contractAddress}.${fromAddress}`);
          tokenAccounts.add(`${contractAddress}.${toAddress}`);
          logs.push(log);
        }
      });
      wrappedTxData[receipt.transactionHash] = {
        receipt: {
          ...receipt,
          logs,
        },
        response: transactions[index],
      };
    } catch (e) {
      console.error(e);
      console.log(receipt.logs);
    }
  });

  return { wrappedTxData, addresses, tokenAccounts };
};

export const saveToJson = async (
  balanceChanges: BalanceChangeEvent[],
  blockNumber: number
) => {
  writeFile(
    `./output/${blockNumber}.json`,
    JSON.stringify(balanceChanges),
    "utf8",
    (err: any) => {
      if (err) {
        console.log(`Error writing file: ${err}`);
      } else {
        console.log(`File is written successfully!`);
      }
    }
  );
};

export const undefinedFilter = <T>(x: T | undefined): x is T => x !== undefined;
