package io.github.s1po0.sipaneffects;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.PluginMethod;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Tiny HTTP server on the LAN (port 8787) that forwards MCP JSON-RPC
 * requests to the JavaScript side (the embedded MCP core in the WebView)
 * and returns its responses. This gives external AI agents (Claude/Cursor
 * on a PC on the same Wi-Fi) a real link to control the project on the phone:
 * http://&lt;phone-lan-ip&gt;:8787/mcp
 */
@CapacitorPlugin(name = "McpServer")
public class McpServerPlugin extends Plugin {

    private static final int PORT = 8787;

    private ServerSocket serverSocket;
    private volatile boolean running = false;
    private final ConcurrentHashMap<String, CompletableFuture<String[]>> pending = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();

    private String lanIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface iface : Collections.list(ifaces)) {
                if (!iface.isUp() || iface.isLoopback() || iface.isVirtual()) continue;
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                for (InetAddress addr : Collections.list(addrs)) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "127.0.0.1";
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            JSObject result = new JSObject();
            result.put("ip", lanIp());
            result.put("port", PORT);
            call.resolve(result);
            return;
        }
        try {
            serverSocket = new ServerSocket(PORT);
            running = true;
            executor.execute(this::acceptLoop);
            JSObject result = new JSObject();
            result.put("ip", lanIp());
            result.put("port", PORT);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("MCP server failed to start: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (Exception ignored) {
        }
        serverSocket = null;
        call.resolve();
    }

    @PluginMethod
    public void respond(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("id required");
            return;
        }
        Integer status = call.getInt("status");
        String body = call.getString("body");
        CompletableFuture<String[]> future = pending.remove(id);
        if (future != null) {
            future.complete(new String[]{String.valueOf(status != null ? status : 200), body != null ? body : ""});
        }
        call.resolve();
    }

    private void acceptLoop() {
        ServerSocket ss = serverSocket;
        if (ss == null) return;
        while (running) {
            try {
                Socket sock = ss.accept();
                executor.execute(() -> handle(sock));
            } catch (Exception e) {
                if (!running) break;
            }
        }
    }

    private void handle(Socket sock) {
        try {
            sock.setSoTimeout(30000);
            InputStream raw = sock.getInputStream();

            // Read header bytes until CRLFCRLF (byte-accurate for UTF-8 bodies).
            ByteArrayOutputStream headerBuf = new ByteArrayOutputStream();
            int[] pat = {'\r', '\n', '\r', '\n'};
            int matched = 0;
            int b;
            boolean done = false;
            while ((b = raw.read()) != -1) {
                headerBuf.write(b);
                if (b == pat[matched]) matched++;
                else matched = (b == '\r') ? 1 : 0;
                if (matched == 4) { done = true; break; }
                if (headerBuf.size() > 65536) break;
            }
            if (!done) { sock.close(); return; }
            String headers = new String(headerBuf.toByteArray(), StandardCharsets.ISO_8859_1);
            String[] lines = headers.split("\r\n");
            String[] first = lines[0].split(" ");
            String method = first.length > 0 ? first[0] : "GET";
            String path = first.length > 1 ? first[1] : "/";
            int contentLength = 0;
            for (String line : lines) {
                if (line.toLowerCase().startsWith("content-length:")) {
                    try { contentLength = Integer.parseInt(line.substring(line.indexOf(':') + 1).trim()); } catch (Exception ignored) {}
                }
            }

            if (contentLength < 0 || contentLength > 2_000_000) {
                writeResponse(sock, 400, "{\"error\":\"body too large\"}");
                return;
            }
            byte[] bodyBytes = new byte[contentLength];
            int read = 0;
            while (read < contentLength) {
                int n = raw.read(bodyBytes, read, contentLength - read);
                if (n == -1) break;
                read += n;
            }
            String body = new String(bodyBytes, 0, read, StandardCharsets.UTF_8);

            if ("OPTIONS".equalsIgnoreCase(method)) {
                writeResponse(sock, 204, "");
                return;
            }

            String id = UUID.randomUUID().toString();
            CompletableFuture<String[]> future = new CompletableFuture<>();
            pending.put(id, future);
            JSObject data = new JSObject();
            data.put("id", id);
            data.put("method", method);
            data.put("path", path);
            data.put("body", body);
            notifyListeners("mcpRequest", data);

            String[] response;
            try {
                response = future.get(25, TimeUnit.SECONDS);
            } catch (Exception e) {
                response = new String[]{"504", "{\"error\":\"timeout waiting for app\"}"};
            }
            pending.remove(id);
            int status = 200;
            try { status = Integer.parseInt(response[0]); } catch (Exception ignored) {}
            writeResponse(sock, status, response[1]);
        } catch (Exception e) {
            try { writeResponse(sock, 500, "{\"error\":\"server error\"}"); } catch (Exception ignored) {}
        } finally {
            try { sock.close(); } catch (Exception ignored) {}
        }
    }

    private void writeResponse(Socket sock, int status, String body) throws Exception {
        String reason;
        switch (status) {
            case 204: reason = "No Content"; break;
            case 400: reason = "Bad Request"; break;
            case 404: reason = "Not Found"; break;
            case 500: reason = "Internal Server Error"; break;
            case 504: reason = "Gateway Timeout"; break;
            default: reason = "OK"; break;
        }
        byte[] bodyBytes = body.getBytes(StandardCharsets.UTF_8);
        String head = "HTTP/1.1 " + status + " " + reason + "\r\n"
            + "Content-Type: application/json\r\n"
            + "Content-Length: " + bodyBytes.length + "\r\n"
            + "Access-Control-Allow-Origin: *\r\n"
            + "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
            + "Access-Control-Allow-Headers: Content-Type, Accept\r\n"
            + "Connection: close\r\n\r\n";
        OutputStream out = sock.getOutputStream();
        out.write(head.getBytes(StandardCharsets.US_ASCII));
        out.write(bodyBytes);
        out.flush();
    }
}
