"use strict";

const http = require("node:http");
const { pipeline } = require("node:stream");

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "content-length",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function clientEndpoint(request) {
  const host = request.headers["x-forwarded-host"] || request.headers.host;
  const protocol = request.headers["x-forwarded-proto"] === "https" ? "wss:" : "ws:";

  if (typeof host !== "string" || !/^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(:\d{1,5})?$/i.test(host)) {
    throw new Error("Invalid client host header");
  }

  return `${protocol}//${host}`;
}

function rewriteDebuggerUrls(value, endpoint) {
  if (Array.isArray(value)) {
    return value.map((item) => rewriteDebuggerUrls(item, endpoint));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      if (key === "webSocketDebuggerUrl" && typeof item === "string") {
        const debuggerUrl = new URL(item);
        if (debuggerUrl.protocol !== "ws:" && debuggerUrl.protocol !== "wss:") {
          throw new Error("Chrome returned an unsupported debugger URL");
        }
        const externalUrl = new URL(endpoint);
        debuggerUrl.protocol = externalUrl.protocol;
        debuggerUrl.host = externalUrl.host;
        return [key, debuggerUrl.toString()];
      }
      return [key, rewriteDebuggerUrls(item, endpoint)];
    }));
  }
  return value;
}

function forwardedHeaders(headers, upstreamHost, upstreamPort) {
  // Chrome's CDP server rejects the IP-literal Host header even when its
  // listener is bound to loopback. Use the localhost name for both HTTP and
  // WebSocket requests while connecting to the loopback address underneath.
  const result = { ...headers, host: `localhost:${upstreamPort}` };
  for (const header of HOP_BY_HOP_HEADERS) delete result[header];
  result["accept-encoding"] = "identity";
  return result;
}

function sendError(response, statusCode, message) {
  const body = JSON.stringify({ error: message });
  response.writeHead(statusCode, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  response.end(body);
}

function createCdpProxy({
  listenHost = "0.0.0.0",
  listenPort = 9222,
  upstreamHost = "127.0.0.1",
  upstreamPort = 9223,
} = {}) {
  const server = http.createServer((request, response) => {
    let endpoint;
    try {
      endpoint = clientEndpoint(request);
    } catch {
      sendError(response, 400, "Invalid Host header");
      return;
    }

    const proxyRequest = http.request({
      hostname: upstreamHost,
      port: upstreamPort,
      method: request.method,
      path: request.url,
      headers: forwardedHeaders(request.headers, upstreamHost, upstreamPort),
    }, (upstreamResponse) => {
      const discoveryPath = request.url.split("?", 1)[0];
      const isDiscovery = discoveryPath === "/json/version" || discoveryPath === "/json/list";
      if (!isDiscovery) {
        response.writeHead(upstreamResponse.statusCode, upstreamResponse.headers);
        pipeline(upstreamResponse, response, () => {});
        return;
      }

      const chunks = [];
      upstreamResponse.on("data", (chunk) => chunks.push(chunk));
      upstreamResponse.on("end", () => {
        try {
          const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          const body = JSON.stringify(rewriteDebuggerUrls(value, endpoint));
          const headers = { ...upstreamResponse.headers };
          for (const header of HOP_BY_HOP_HEADERS) delete headers[header];
          headers["content-type"] = "application/json; charset=utf-8";
          headers["content-length"] = Buffer.byteLength(body);
          headers["cache-control"] = "no-store";
          response.writeHead(upstreamResponse.statusCode, headers);
          response.end(body);
        } catch {
          sendError(response, 502, "Chrome returned invalid CDP discovery data");
        }
      });
    });

    proxyRequest.on("error", () => sendError(response, 502, "Chrome CDP endpoint is unavailable"));
    request.pipe(proxyRequest);
  });

  server.on("upgrade", (request, socket, clientHead) => {
    const headers = forwardedHeaders(request.headers, upstreamHost, upstreamPort);
    headers.connection = "Upgrade";
    headers.upgrade = "websocket";
    // Node CDP clients can send a synthetic Origin, which Chrome rejects unless
    // remote-allow-origins is widened. The proxy is exposed only on the trusted
    // Home Assistant network, so remove Origin before forwarding to Chrome.
    delete headers.origin;

    const proxyRequest = http.request({
      hostname: upstreamHost,
      port: upstreamPort,
      method: request.method,
      path: request.url,
      headers,
    });

    proxyRequest.on("upgrade", (upstreamResponse, upstreamSocket, upstreamHead) => {
      const responseHeaders = Object.entries(upstreamResponse.headers)
        .filter(([name]) => !HOP_BY_HOP_HEADERS.has(name.toLowerCase()))
        .map(([name, value]) => `${name}: ${Array.isArray(value) ? value.join(", ") : value}`);
      socket.write([
        `HTTP/${upstreamResponse.httpVersion} ${upstreamResponse.statusCode} ${upstreamResponse.statusMessage}`,
        "Connection: Upgrade",
        "Upgrade: websocket",
        ...responseHeaders,
        "",
        "",
      ].join("\r\n"));

      if (upstreamHead.length) socket.write(upstreamHead);
      if (clientHead.length) upstreamSocket.write(clientHead);
      upstreamSocket.on("error", () => socket.destroy());
      socket.on("error", () => upstreamSocket.destroy());
      socket.on("close", () => upstreamSocket.destroy());
      pipeline(upstreamSocket, socket, () => {});
      pipeline(socket, upstreamSocket, () => {});
    });

    proxyRequest.on("response", (upstreamResponse) => {
      socket.end(`HTTP/1.1 ${upstreamResponse.statusCode} ${upstreamResponse.statusMessage}\r\nConnection: close\r\n\r\n`);
      upstreamResponse.resume();
    });
    proxyRequest.on("error", () => socket.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n"));
    proxyRequest.end();
  });

  server.listen(listenPort, listenHost);
  return server;
}

if (require.main === module) {
  const listenPort = Number.parseInt(process.env.CDP_LISTEN_PORT || "9222", 10);
  const upstreamPort = Number.parseInt(process.env.CDP_UPSTREAM_PORT || "9223", 10);
  createCdpProxy({ listenPort, upstreamPort });
  process.stdout.write(`CDP proxy listening on ${listenPort}; Chrome CDP is loopback-only.\n`);
}

module.exports = { createCdpProxy };
