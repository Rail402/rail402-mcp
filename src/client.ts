import { createPublicClient, createWalletClient, http, type Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base, baseSepolia } from "viem/chains";
import { fetchWithPayment, NETWORKS } from "@rail402/x402";
import type { Rail402Config } from "./config.js";

export interface ServiceSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  priceAmount: string;
  priceCurrency: string;
  network: string;
}

export interface ServiceDetail extends ServiceSummary {
  endpointUrl: string;
  httpMethod: string;
  inputSchema: unknown;
  outputSchema: unknown;
  exampleRequest: unknown;
  exampleResponse: unknown;
  documentation?: string;
  providerWalletAddress: string;
}

/** Thin client over the public Rail402 marketplace API + x402 payments. */
export class Rail402Client {
  constructor(private readonly config: Rail402Config) {}

  private chain() {
    return this.config.network === "base" ? base : baseSepolia;
  }

  async listServices(opts: { category?: string; query?: string; limit?: number } = {}): Promise<ServiceSummary[]> {
    const url = new URL(`${this.config.apiBase}/api/agent/services`);
    if (opts.category) url.searchParams.set("category", opts.category);
    if (opts.query) url.searchParams.set("q", opts.query);
    if (opts.limit) url.searchParams.set("limit", String(opts.limit));

    const res = await fetch(url, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`Marketplace returned ${res.status}`);
    const body = (await res.json()) as { services?: ServiceSummary[] } | ServiceSummary[];
    return Array.isArray(body) ? body : body.services ?? [];
  }

  async getServiceDetails(idOrSlug: string): Promise<ServiceDetail> {
    const res = await fetch(`${this.config.apiBase}/api/services/${encodeURIComponent(idOrSlug)}`, {
      headers: { accept: "application/json" },
    });
    if (res.status === 404) throw new Error(`Service "${idOrSlug}" not found`);
    if (!res.ok) throw new Error(`Marketplace returned ${res.status}`);
    return (await res.json()) as ServiceDetail;
  }

  /** Execute a paid service call, settling the x402 challenge automatically. */
  async callService(idOrSlug: string, input: unknown): Promise<{ status: number; body: unknown; txPaid: boolean }> {
    if (!this.config.privateKey) {
      throw new Error(
        "call_service requires RAIL402_PRIVATE_KEY (a funded agent wallet). " +
          "Set it in your MCP server config to enable paid calls.",
      );
    }
    const detail = await this.getServiceDetails(idOrSlug);
    const wallet = createWalletClient({
      account: privateKeyToAccount(this.config.privateKey),
      chain: this.chain(),
      transport: http(this.config.rpcUrl),
    });

    const callUrl = `${this.config.apiBase}/api/services/${detail.id}/call`;
    const res = await fetchWithPayment(
      callUrl,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input }),
      },
      wallet,
    );
    const body = await res.json().catch(() => null);
    return { status: res.status, body, txPaid: res.status < 300 };
  }

  /** Check whether a USDC payment transaction succeeded on Base. */
  async checkPaymentStatus(txHash: string): Promise<{
    found: boolean;
    status?: "success" | "reverted";
    confirmations?: number;
    blockNumber?: string;
    usdcContract: string;
  }> {
    const net = NETWORKS[this.config.network];
    const client = createPublicClient({ transport: http(this.config.rpcUrl ?? net.defaultRpc) });
    try {
      const receipt = await client.getTransactionReceipt({ hash: txHash as Hash });
      const head = await client.getBlockNumber();
      return {
        found: true,
        status: receipt.status,
        confirmations: Number(head - receipt.blockNumber + 1n),
        blockNumber: receipt.blockNumber.toString(),
        usdcContract: net.usdc,
      };
    } catch {
      return { found: false, usdcContract: net.usdc };
    }
  }
}
