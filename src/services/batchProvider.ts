import { JsonRpcBatchProvider } from "@ethersproject/providers";
const batchProvider = new JsonRpcBatchProvider(
  "https://eth-rpc.gateway.pokt.network/"
);

export default batchProvider;
