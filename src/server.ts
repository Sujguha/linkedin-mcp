import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ZodRawShape } from "zod";
import { LinkedInClient } from "./linkedin/client.js";
import { BrowserSession, LoginRequiredError } from "./browser/session.js";
import type { Config } from "./config.js";
import { allTools } from "./tools/index.js";

export interface ToolContext {
  session: BrowserSession;
  client: LinkedInClient;
}

export interface ToolDefinition<Args extends ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputSchema: Args;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  handler: (args: { [K in keyof Args]: Args[K]["_output"] }, ctx: ToolContext) => Promise<{
    structuredContent: Record<string, unknown>;
    text: string;
  }>;
}

function registerTool<Args extends ZodRawShape>(
  server: McpServer,
  ctx: ToolContext,
  def: ToolDefinition<Args>,
): void {
  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.inputSchema,
      annotations: {
        readOnlyHint: def.readOnlyHint,
        destructiveHint: def.destructiveHint,
        idempotentHint: def.readOnlyHint,
        openWorldHint: true,
      },
    },
    callback as ToolCallback<Args>,
  );

  async function callback(args: unknown): Promise<CallToolResult> {
    try {
      const result = await def.handler(args as never, ctx);
      return {
        structuredContent: result.structuredContent,
        content: [{ type: "text", text: result.text }],
      };
    } catch (err) {
      if (err instanceof LoginRequiredError) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Not signed in to LinkedIn yet. Run `linkedin-mcp --login` once, sign in in the browser window it opens, then retry.",
            },
          ],
        };
      }
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [{ type: "text", text: `LinkedIn request failed: ${message}` }],
      };
    }
  }
}

export function createServer(config: Config): McpServer {
  const session = new BrowserSession(config);
  const client = new LinkedInClient(session);
  const ctx: ToolContext = { session, client };

  const server = new McpServer({ name: "linkedin-mcp", version: "0.1.0" });

  for (const def of allTools()) {
    registerTool(server, ctx, def);
  }

  return server;
}
