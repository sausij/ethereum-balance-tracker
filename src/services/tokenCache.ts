import { Contract } from "ethers";
import { OnChainTokenData } from "../types";
import { getErc20Instance } from "../utils";
import batchProvider from "./batchProvider";

const getSymbol = async (contract: Contract): Promise<string> => {
  try {
    const symbol = await contract.symbol();
    return symbol;
  } catch {
    return "";
  }
};

const getDecimals = async (contract: Contract): Promise<number> => {
  try {
    const decimals = await contract.decimals();
    return decimals;
  } catch {
    return 18;
  }
};
//TODO: Allow input of array & process in single JSON RPC request
class TokenCache {
  private addressToDetails = new Map<string, OnChainTokenData>();

  get = (tokenAddress: string) => this.addressToDetails.get(tokenAddress);

  processAddresses = async (tokenAddresses: Set<string>) => {
    const tokenAddressesArray = Array.from(tokenAddresses.values());
    await Promise.all(
      tokenAddressesArray.map(async (address) => {
        const contractAddress = address.split(".")[0];
        const fromCache = this.addressToDetails.get(contractAddress);
        if (!fromCache) {
          const erc20Instance = getErc20Instance(
            contractAddress,
            batchProvider
          );
          const promises = [
            getDecimals(erc20Instance),
            getSymbol(erc20Instance),
          ];
          const [decimals, symbol] = await Promise.all(promises);
          const data = {
            mint: contractAddress,
            decimals: decimals as number,
            symbol: symbol as string,
          };
          this.addressToDetails.set(contractAddress, data);
        }
      })
    );
  };
}

const tokenCache = new TokenCache();

export default tokenCache;
