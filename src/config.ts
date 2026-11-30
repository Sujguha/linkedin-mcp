import os from "node:os";
import path from "node:path";
import { z } from "zod";

const envSchema = z.object({
  LINKEDIN_MCP_STATE_DIR: z.string().optional(),
  LINKEDIN_MCP_HEADLESS: z
    .string()
    .optional()
    .transform((v) => (v ?? "true").toLowerCase() !== "false"),
  LINKEDIN_MCP_NAV_TIMEOUT_MS: z
    .string()
    .optional()
    .transform((v) => (v ? Number.parseInt(v, 10) : 20000)),
});

export interface Config {
  stateDir: string;
  storageStatePath: string;
  headless: boolean;
  navTimeoutMs: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.parse(env);
  const stateDir =
    parsed.LINKEDIN_MCP_STATE_DIR?.trim() ||
    path.join(os.homedir(), ".linkedin-mcp", "state");

  return {
    stateDir,
    storageStatePath: path.join(stateDir, "storage-state.json"),
    headless: parsed.LINKEDIN_MCP_HEADLESS,
    navTimeoutMs: parsed.LINKEDIN_MCP_NAV_TIMEOUT_MS,
  };
}
