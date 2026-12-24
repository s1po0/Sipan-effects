/** Vercel Node serverless entrypoint for the public Newroz Chess MCP server. */
export default async function handler(req, res) {
  process.env.MCP_REMOTE = '1';
  process.env.MCP_COMMIT ||= 'ee48e4f171159e000c962f0be5f06ea0b6391797';
  const { handleMcpRequest } = await import('../mcp-server/index.mjs');
  return handleMcpRequest(req, res);
}
