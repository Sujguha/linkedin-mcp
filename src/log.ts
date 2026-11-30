// stdout is the MCP protocol channel in stdio mode; diagnostics go to stderr only.
export function logInfo(message: string): void {
  console.error(`[linkedin-mcp] ${message}`);
}

export function logError(message: string, err?: unknown): void {
  const suffix = err instanceof Error ? ` ${err.message}` : err ? ` ${String(err)}` : "";
  console.error(`[linkedin-mcp] ${message}${suffix}`);
}
