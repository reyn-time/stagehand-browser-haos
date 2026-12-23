const assert = require("node:assert/strict");
const http = require("node:http");
const net = require("node:net");
const { once } = require("node:events");
const test = require("node:test");
const { createCdpProxy } = require("../rootfs/usr/local/bin/cdp-proxy");

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function close(server) {
  const closed = once(server, "close");
  server.close();
  server.closeAllConnections();
  await closed;
}

test("CDP discovery advertises WebSocket URLs at the exposed endpoint", async (t) => {
  const upstream = http.createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    if (request.url === "/json/version") {
      response.end(JSON.stringify({ webSocketDebuggerUrl: "ws://127.0.0.1:9223/devtools/browser/session" }));
      return;
    }
    if (request.url === "/json/list") {
      response.end(JSON.stringify([
        { webSocketDebuggerUrl: "ws://localhost:9223/devtools/page/tab" },
      ]));
      return;
    }
    response.writeHead(404).end();
  });
  const upstreamPort = await listen(upstream);
  const proxy = createCdpProxy({ upstreamPort, listenHost: "127.0.0.1", listenPort: 0 });
  const proxyPort = await listen(proxy);
  t.after(async () => { await Promise.all([close(proxy), close(upstream)]); });

  const version = await fetch(`http://127.0.0.1:${proxyPort}/json/version`).then((r) => r.json());
  const targets = await fetch(`http://127.0.0.1:${proxyPort}/json/list`).then((r) => r.json());

  assert.equal(version.webSocketDebuggerUrl, `ws://127.0.0.1:${proxyPort}/devtools/browser/session`);
  assert.equal(targets[0].webSocketDebuggerUrl, `ws://127.0.0.1:${proxyPort}/devtools/page/tab`);
});

test("CDP proxy forwards WebSocket upgrades to Chrome", async (t) => {
  let observedRequest;
  let upstreamSocket;
  let client;
  const upstream = http.createServer();
  upstream.on("upgrade", (request, socket) => {
    observedRequest = request;
    upstreamSocket = socket;
    socket.write([
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      "Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=",
      "\r\n",
    ].join("\r\n"));
    socket.on("data", (chunk) => socket.write(Buffer.concat([Buffer.from("echo:"), chunk])));
  });
  const upstreamPort = await listen(upstream);
  const proxy = createCdpProxy({ upstreamPort, listenHost: "127.0.0.1", listenPort: 0 });
  const proxyPort = await listen(proxy);
  t.after(async () => {
    client?.destroy();
    upstreamSocket?.destroy();
    await Promise.all([close(proxy), close(upstream)]);
  });

  client = net.connect(proxyPort, "127.0.0.1");
  await once(client, "connect");
  client.write([
    "GET /devtools/browser/session HTTP/1.1",
    `Host: 127.0.0.1:${proxyPort}`,
    "Connection: Upgrade",
    "Upgrade: websocket",
    "Sec-WebSocket-Version: 13",
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
    "Origin: http://automation-client",
    "\r\n",
  ].join("\r\n"));
  let response = "";
  client.on("data", (chunk) => { response += chunk.toString("utf8"); });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("WebSocket upgrade timed out")), 2000);
    const check = () => {
      if (response.includes("101 Switching Protocols")) {
        clearTimeout(timeout);
        resolve();
      }
    };
    client.on("data", check);
  });

  assert.match(response, /101 Switching Protocols/);
  assert.equal(observedRequest.url, "/devtools/browser/session");
  assert.match(observedRequest.headers.host, /^localhost:\d+$/);
  assert.equal(observedRequest.headers.origin, undefined);
  client.write("probe");
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("WebSocket payload did not reach Chrome and return")), 2000);
    const check = () => {
      if (response.includes("echo:probe")) {
        clearTimeout(timeout);
        resolve();
      }
    };
    client.on("data", check);
  });
  assert.match(response, /echo:probe/);
  client.destroy();
});
