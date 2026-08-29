import http from "node:http";

const port = Number(process.env.PORT || 10000);
const upstreamBase = String(process.env.UPSTREAM_BASE_URL || "https://yuexinmiao-relay.fengjianliuxu.workers.dev")
  .trim().replace(/\/+$/, "");
const maxBodyBytes = 12 * 1024 * 1024;
const timeoutMs = 25_000;

const hopByHop = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade", "host"
]);

function corsHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,x-requested-with"
  };
}

function writeJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...corsHeaders() });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBodyBytes) throw new Error("request_too_large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function copyResponseHeaders(response) {
  const headers = { ...corsHeaders() };
  for (const [key, value] of response.headers) {
    if (!hopByHop.has(key.toLowerCase())) headers[key] = value;
  }
  return headers;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }
  if (req.url === "/api/health" && req.method === "GET") {
    writeJson(res, 200, { ok: true, service: "yuexinmiao-render-relay", upstreamConfigured: Boolean(upstreamBase) });
    return;
  }

  const requestUrl = new URL(req.url || "/", "http://render-relay.local");
  const target = new URL(requestUrl.pathname + requestUrl.search, upstreamBase + "/");
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!hopByHop.has(key.toLowerCase()) && value !== undefined) headers[key] = value;
  }
  headers["x-forwarded-by"] = "yuexinmiao-render-relay";

  let body;
  try {
    body = req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);
  } catch (error) {
    if (error.message === "request_too_large") {
      writeJson(res, 413, { error: { type: "request_too_large", message: "请求内容过大" } });
      return;
    }
    writeJson(res, 400, { error: { type: "invalid_request", message: "请求内容无法读取" } });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(target, {
      method: req.method,
      headers,
      body,
      signal: controller.signal,
      redirect: "manual"
    });
    res.writeHead(response.status, copyResponseHeaders(response));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    writeJson(res, 502, { error: {
      type: timedOut ? "upstream_timeout" : "upstream_unavailable",
      message: timedOut ? "上游服务响应超时" : "上游服务暂时不可用"
    } });
  } finally {
    clearTimeout(timer);
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`yuexinmiao Render relay listening on ${port}`);
});
