/** Vercel Node serverless entrypoint for the public Newroz Chess MCP server. */
export default async function handler(req, res) {
  process.env.MCP_REMOTE = '1';
  const { handleMcpRequest } = await import('../mcp-server/index.mjs');
  return handleMcpRequest(req, res);
}
