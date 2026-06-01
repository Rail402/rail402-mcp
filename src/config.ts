import type { X402Network } from "@rail402/x402";

export interface Rail402Config {
  /** Base URL of the Rail402 marketplace API. */
  apiBase: string;
  /** Network for payments and on-chain checks. */
  network: X402Network;
  /** Optional RPC override for Base. */
  rpcUrl?: string;
  /** Agent private key (0x...) — required only for `call_service`. */
  privateKey?: `0x${string}`;
}

export function loadConfig(): Rail402Config {
  const network = (process.env.RAIL402_NETWORK ?? "base") as X402Network;
  const pk = process.env.RAIL402_PRIVATE_KEY;
  return {
    apiBase: (process.env.RAIL402_API_BASE ?? "https://rail402.app").replace(/\/$/, ""),
    network,
    rpcUrl: process.env.RAIL402_RPC_URL,
    privateKey: pk && /^0x[0-9a-fA-F]{64}$/.test(pk) ? (pk as `0x${string}`) : undefined,
  };
}
