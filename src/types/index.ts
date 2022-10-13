import {
  TransactionReceipt,
  TransactionResponse,
} from "@ethersproject/providers";

export type Dictionary<T> = { [key: string]: T };
export interface OnChainTokenData {
  mint: string;
  symbol: string;
  decimals: number;
}

export interface TokenChange {
  symbol: string;
  mint: string;
  preAmount: string; // Converted to decimals based on token information
  postAmount: string; // Converted to decimals based on token information
}

export enum BlockchainType {
  Solana = 0,
  Near,
  Ethereum,
}

export interface BalanceChangeEvent {
  currencyString: string;
  accountAddress: string;
  accountAddressBlockchain: BlockchainType;
  currentNativeBalance: string; // Converted to decimals
  previousNativeBalance: string; // Converted to decimals
  transactionCost: string; // Converted to decimals
  blockHash?: string;
  sequenceNumber: number; // Block number
  changeSignature: string; // Transaction signature
  tokenChanges: TokenChange[];
}

export interface WrappedTxData {
  receipt: TransactionReceipt;
  response: TransactionResponse;
}
