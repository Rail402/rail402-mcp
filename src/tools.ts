import type { Rail402Client } from "./client.js";

/** JSON-Schema tool definitions advertised to the LLM. */
export const TOOL_DEFINITIONS = [
  {
    name: "list_services",
    description:
      "Browse the Rail402 marketplace of paid APIs. Optionally filter by category or a free-text query. Returns each service's id, name, description, and price.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Filter by category, e.g. Security, Analytics, DeFi." },
        query: { type: "string", description: "Free-text search across name, description, and tags." },
        limit: { type: "number", description: "Max results (default 20)." },
      },
    },
  },
  {
    name: "get_service_details",
    description:
      "Get full details for one service: input/output JSON Schema, price, HTTP method, example request/response, and documentation. Call this before call_service to learn the required input shape.",
    inputSchema: {
      type: "object",
      required: ["service"],
      properties: {
        service: { type: "string", description: "Service id or slug (from list_services)." },
      },
    },
  },
  {
    name: "call_service",
    description:
      "Execute a paid Rail402 API call. Automatically settles the x402 USDC payment on Base using the configured agent wallet, then returns the provider's response. Requires RAIL402_PRIVATE_KEY to be configured.",
    inputSchema: {
      type: "object",
      required: ["service", "input"],
      properties: {
        service: { type: "string", description: "Service id or slug." },
        input: { type: "object", description: "Request payload matching the service's inputSchema." },
      },
    },
  },
  {
    name: "check_payment_status",
    description:
      "Verify a USDC payment transaction on Base by its transaction hash. Returns success/reverted status and confirmation count.",
    inputSchema: {
      type: "object",
      required: ["txHash"],
      properties: {
        txHash: { type: "string", description: "0x-prefixed 32-byte transaction hash." },
      },
    },
  },
] as const;

type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };

function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
}

/** Dispatch a tool call to the Rail402 client. */
export async function handleTool(
  client: Rail402Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  try {
    switch (name) {
      case "list_services": {
        const services = await client.listServices({
          category: args.category as string | undefined,
          query: args.query as string | undefined,
          limit: args.limit as number | undefined,
        });
        return ok({ count: services.length, services });
      }
      case "get_service_details": {
        if (typeof args.service !== "string") return fail("`service` must be a string");
        return ok(await client.getServiceDetails(args.service));
      }
      case "call_service": {
        if (typeof args.service !== "string") return fail("`service` must be a string");
        const result = await client.callService(args.service, args.input ?? {});
        return ok(result);
      }
      case "check_payment_status": {
        if (typeof args.txHash !== "string") return fail("`txHash` must be a string");
        return ok(await client.checkPaymentStatus(args.txHash));
      }
      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}
