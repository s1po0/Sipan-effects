import { registerPlugin } from '@capacitor/core';
import { handleNativeRequest, isRelativeApiPath } from './nativeHandler';

/**
 * Native LAN HTTP server bridge (Android only).
 *
 * The Java plugin (McpServerPlugin) listens on port 8787 on the phone's
 * Wi-Fi interface and forwards every HTTP request into the WebView via the
 * "mcpRequest" event. We run the same JSON-RPC handler as the hosted
 * endpoint, then send the response back to Java, which writes it to the
 * socket. Result: external AI agents on the same Wi-Fi can use
 * http://<phone-ip>:8787/mcp directly.
 */

export interface McpServerPluginNative {
  start(): Promise<{ ip: string; port: number }>;
  stop(): Promise<void>;
  respond(options: { id: string; status: number; body: string }): Promise<void>;
  addListener(
    eventName: 'mcpRequest',
    listenerFunc: (event: { id: string; method: string; path: string; body: string }) => void,
  ): Promise<unknown>;
}

const McpServer = registerPlugin<McpServerPluginNative>('McpServer');

let started = false;
let listenerAttached = false;

export function isNativeServerStarted(): boolean {
  return started;
}

/** Start the on-device LAN server. Returns the LAN URL or null when unavailable (web). */
export async function startNativeServer(): Promise<string | null> {
  if (listenerAttached) {
    try {
      const res = await McpServer.start();
      started = true;
      return `http://${res.ip}:${res.port}/mcp`;
    } catch {
      return null;
    }
  }
  try {
    await McpServer.addListener('mcpRequest', async (event) => {
      try {
        if (!isRelativeApiPath(event.path)) {
          await McpServer.respond({
            id: event.id,
            status: 404,
            body: JSON.stringify({ error: 'not found' }),
          });
          return;
        }
        const res = await handleNativeRequest(event.method, event.path, event.body);
        await McpServer.respond({ id: event.id, status: res.status, body: res.body });
      } catch (err) {
        try {
          await McpServer.respond({
            id: event.id,
            status: 500,
            body: JSON.stringify({ error: String(err) }),
          });
        } catch {
          /* socket may already be gone */
        }
      }
    });
    listenerAttached = true;
    const res = await McpServer.start();
    started = true;
    return `http://${res.ip}:${res.port}/mcp`;
  } catch {
    return null;
  }
}

export async function stopNativeServer(): Promise<void> {
  try {
    await McpServer.stop();
  } catch {
    /* not running */
  }
  started = false;
}
