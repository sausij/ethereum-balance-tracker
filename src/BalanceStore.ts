import { BigNumber } from "ethers";
import batchProvider from "./services/batchProvider";
import { getErc20Instance } from "./utils";

export class BalanceStore {
  private balances = new Map<string, BigNumber>();

  fetchNativeBalances = async (addresses: Set<string>, blockNumber: number) => {
    await Promise.all(
      Array.from(addresses.values()).map((address) =>
        batchProvider.getBalance(address, blockNumber - 1).then((balance) => {
          this.balances.set(address, balance);
        })
      )
    );
  };

  fetchTokenAccountBalances = async (
    accounts: Set<string>,
    blockNumber: number
  ) => {
    await Promise.all(
      Array.from(accounts.values()).map(async (tokenAccount) => {
        const [contractAddress, address] = tokenAccount.split(".");
        const contract = getErc20Instance(contractAddress, batchProvider);
        const balance = await contract.balanceOf(address, {
          blockTag: blockNumber - 1,
        });
        this.balances.set(tokenAccount, balance);
      })
    );
  };

  addToBalance = ({
    address,
    contractAddress,
    amount,
  }: {
    address: string;
    contractAddress?: string;
    amount: BigNumber;
  }) => {
    const key = contractAddress ? `${contractAddress}.${address}` : address;
    const newVal = this.balances.get(key)!!.add(amount);
    this.balances.set(key, newVal);
  };

  subFromBalance = ({
    address,
    contractAddress,
    amount,
  }: {
    address: string;
    contractAddress?: string;
    amount: BigNumber;
  }) => {
    const key = contractAddress ? `${contractAddress}.${address}` : address;
    const newVal = this.balances.get(key)!!.sub(amount);
    this.balances.set(key, newVal);
  };

  getBalance = ({
    address,
    contractAddress,
  }: {
    address: string;
    contractAddress?: string;
  }) => {
    const key = contractAddress ? `${contractAddress}.${address}` : address;
    return this.balances.get(key)!!;
  };
}
