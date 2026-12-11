import { randomUUID } from "node:crypto";

const ENDPOINT = "https://mcp.chariow.com/public";
const PROTOCOL_VERSION = "2025-03-26";

type Json = Record<string, any>;

type McpSession = {
  accessToken: string;
  sessionId?: string;
  protocolVersion: string;
};

function parseSseData(body: string): Json | null {
  const events = body.split(/\r?\n\r?\n/);
  for (const event of events.reverse()) {
    const data = event.split(/\r?\n/)
      .filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trim())
      .join("\n");
    if (!data || data === "[DONE]") continue;
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Ignore keep-alive and non-JSON SSE frames.
    }
  }
  return null;
}

async function postRpc(session: McpSession, message: Json): Promise<{ payload: Json | null; sessionId?: string }> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: "Bearer " + session.accessToken
  };
  if (session.sessionId) headers["Mcp-Session-Id"] = session.sessionId;
  if (session.protocolVersion) headers["MCP-Protocol-Version"] = session.protocolVersion;

  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers,
    body: JSON.stringify(message),
    cache: "no-store",
    redirect: "error"
  });

  const sessionId = response.headers.get("Mcp-Session-Id") || undefined;
  if (response.status === 202 || response.status === 204) {
    return { payload: null, sessionId };
  }

  const raw = await response.text();
  if (!response.ok) {
    throw new Error("Chariow MCP HTTP " + response.status + ": " + raw.slice(0, 500));
  }

  let payload: Json | null = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    payload = parseSseData(raw);
  } else {
    try { payload = raw ? JSON.parse(raw) : null; } catch {
      payload = parseSseData(raw);
    }
  }
  if (!payload) throw new Error("Chariow MCP returned an empty or invalid JSON-RPC response.");
  if (payload.error) {
    throw new Error("Chariow MCP error: " + String(payload.error.message || payload.error.code || "unknown"));
  }
  return { payload, sessionId };
}

async function readNotification(session: McpSession, method: string, params?: Json) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: "Bearer " + session.accessToken
  };
  if (session.sessionId) headers["Mcp-Session-Id"] = session.sessionId;
  if (session.protocolVersion) headers["MCP-Protocol-Version"] = session.protocolVersion;
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method, ...(params ? { params } : {}) }),
    cache: "no-store",
    redirect: "error"
  });
  if (response.status !== 202 && response.status !== 204 && !response.ok) {
    throw new Error("Chariow MCP notification HTTP " + response.status);
  }
}

function unwrapToolResult(result: Json) {
  if (result?.isError) {
    const text = Array.isArray(result.content)
      ? result.content.map((part: Json) => part.text || "").join("\n")
      : "Tool returned an error.";
    throw new Error("Chariow MCP tool error: " + text.slice(0, 500));
  }
  if (result?.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent;
  }

  const textParts = Array.isArray(result?.content)
    ? result.content.filter((part: Json) => part.type === "text").map((part: Json) => String(part.text || ""))
    : [];

  if (textParts.length) {
    const combined = textParts.join("\n").trim();
    try { return JSON.parse(combined); } catch {
      return { text: combined };
    }
  }
  return result || {};
}

export type ChariowMcpTool = {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, any>;
    required?: string[];
  };
};

export class ChariowMcpClient {
  private readonly session: McpSession;
  private requestCounter = 0;
  private initialized = false;

  private constructor(accessToken: string) {
    this.session = { accessToken, protocolVersion: PROTOCOL_VERSION };
  }

  static async connect(accessToken: string) {
    if (!accessToken) throw new Error("Chariow OAuth access token is missing.");
    const client = new ChariowMcpClient(accessToken);
    const init = await postRpc(client.session, {
      jsonrpc: "2.0",
      id: randomUUID(),
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "Zenit", version: "1.0.0" }
      }
    });
    const server = init.payload?.result;
    if (!server?.protocolVersion) throw new Error("Chariow MCP initialization did not return a protocol version.");
    client.session.protocolVersion = String(server.protocolVersion);
    client.session.sessionId = init.sessionId;
    await readNotification(client.session, "notifications/initialized");
    client.initialized = true;
    return client;
  }

  private async request(method: string, params?: Json) {
    if (!this.initialized) throw new Error("Chariow MCP client is not initialized.");
    const result = await postRpc(this.session, {
      jsonrpc: "2.0",
      id: String(++this.requestCounter),
      method,
      ...(params ? { params } : {})
    });
    if (!result.payload?.result) throw new Error("Chariow MCP did not return a result for " + method);
    if (result.sessionId) this.session.sessionId = result.sessionId;
    return result.payload.result as Json;
  }

  async listTools(): Promise<ChariowMcpTool[]> {
    const all: ChariowMcpTool[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const result = await this.request("tools/list", cursor ? { cursor } : {});
      if (Array.isArray(result.tools)) all.push(...result.tools);
      cursor = result.nextCursor ? String(result.nextCursor) : undefined;
      if (!cursor) break;
    }
    return all;
  }

  async callTool(name: string, args: Json = {}) {
    const result = await this.request("tools/call", { name, arguments: args });
    return unwrapToolResult(result);
  }
}

function normalizedText(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function findChariowTool(tools: ChariowMcpTool[], ...needles: string[]) {
  const wanted = needles.map(normalizedText);
  return tools.find(tool => {
    const name = normalizedText(tool.name);
    return wanted.some(needle => name === needle || name.endsWith(needle) || name.includes(needle));
  });
}

export function makeChariowToolArgs(tool: ChariowMcpTool, storeId?: string, cursor?: string, page = 1) {
  const schema = tool.inputSchema || {};
  const properties = schema.properties || {};
  const args: Json = {};
  const today = new Date();
  const from = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
  const iso = (date: Date) => date.toISOString().slice(0, 10);

  for (const [key, definition] of Object.entries(properties)) {
    const normalized = normalizedText(key);
    if (storeId && (normalized === "storeid" || normalized === "storeuuid" || normalized === "storedocumentid" || normalized === "store")) {
      args[key] = storeId;
    } else if (cursor && (normalized === "cursor" || normalized === "nextcursor" || normalized === "pagecursor")) {
      args[key] = cursor;
    } else if (normalized === "page" || normalized === "pagenumber") {
      args[key] = page;
    } else if (["limit", "perpage", "pagesize", "take", "count"].includes(normalized)) {
      args[key] = 100;
    } else if (["startdate", "fromdate", "datefrom", "start", "since"].includes(normalized)) {
      args[key] = iso(from);
    } else if (["enddate", "todate", "dateto", "end", "until"].includes(normalized)) {
      args[key] = iso(today);
    } else if (definition?.default !== undefined) {
      args[key] = definition.default;
    }
  }

  for (const required of schema.required || []) {
    if (args[required] !== undefined) continue;
    if (properties[required]?.type === "boolean") args[required] = false;
    else if (properties[required]?.type === "number" || properties[required]?.type === "integer") args[required] = 100;
    else if (properties[required]?.type === "array") args[required] = [];
  }

  return args;
}

export function extractChariowRecords(value: any, keys: string[] = []): Json[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(item => item && typeof item === "object");
  if (typeof value !== "object") return [];
  for (const key of [...keys, "data", "items", "results", "records", "stores", "products", "sales", "orders"]) {
    const candidate = value[key];
    if (Array.isArray(candidate)) return candidate.filter(item => item && typeof item === "object");
    if (candidate && typeof candidate === "object") {
      const nested = extractChariowRecords(candidate, keys);
      if (nested.length) return nested;
    }
  }
  return [];
}

export function extractChariowNextCursor(value: any): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const direct = value.nextCursor ?? value.next_cursor ?? value.pagination?.nextCursor ??
    value.pagination?.next_cursor ?? value.meta?.next_cursor ?? value.links?.next_cursor;
  return direct ? String(direct) : undefined;
}
