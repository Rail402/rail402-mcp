#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig } from "./config.js";
import { Rail402Client } from "./client.js";
import { TOOL_DEFINITIONS, handleTool } from "./tools.js";

async function main() {
  const config = loadConfig();
  const client = new Rail402Client(config);

  const server = new Server(
    { name: "rail402-mcp", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOL_DEFINITIONS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args } = req.params;
    return handleTool(client, name, (args ?? {}) as Record<string, unknown>);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Logs go to stderr so they never corrupt the stdio JSON-RPC stream.
  console.error(
    `rail402-mcp ready (network=${config.network}, api=${config.apiBase}, paidCalls=${config.privateKey ? "enabled" : "disabled"})`,
  );
}

main().catch((err) => {
  console.error("rail402-mcp failed to start:", err);
  process.exit(1);
});
