import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";

import { checkConnectivity } from "./check.ts";
import {
  readConfig,
  toView,
  writeConfig,
  type StoredModelConfig,
} from "./config-store.ts";
import { asRecord, isHttpUrl } from "./utils.ts";

export interface ApiDeps {
  readonly home: string;
  readonly fetchImpl?: typeof fetch;
}

class BadRequest extends Error {}

const MAX_BODY_BYTES = 64 * 1024;
const JSON_TYPE = { "content-type": "application/json; charset=utf-8" };

interface PutBody {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly apiKey?: string;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, JSON_TYPE);
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      throw new BadRequest("请求体过大");
    }
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) {
    throw new BadRequest("请求体不是合法 JSON");
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new BadRequest("请求体不是合法 JSON");
  }
}

function validateConfigFields(
  body: unknown,
):
  { ok: true; value: PutBody } | { ok: false; fields: Record<string, string> } {
  const record = asRecord(body);
  const baseUrl =
    typeof record.baseUrl === "string" ? record.baseUrl.trim() : "";
  const modelId =
    typeof record.modelId === "string" ? record.modelId.trim() : "";
  const apiKey = typeof record.apiKey === "string" ? record.apiKey.trim() : "";
  const fields: Record<string, string> = {};
  if (baseUrl.length === 0) {
    fields.baseUrl = "请输入 API 地址";
  } else if (!isHttpUrl(baseUrl)) {
    fields.baseUrl = "API 地址必须是合法的 http(s) URL";
  }
  if (modelId.length === 0) {
    fields.modelId = "请输入模型标识";
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }
  return {
    ok: true,
    value: { baseUrl, modelId, ...(apiKey ? { apiKey } : {}) },
  };
}

function requestUrl(req: IncomingMessage): URL {
  return new URL(req.url ?? "/", "http://localhost");
}

export function createApp(deps: ApiDeps): Server {
  return createServer((req, res) => {
    void handle(req, res, deps);
  });
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ApiDeps,
): Promise<void> {
  try {
    const handled = await route(req, res, deps);
    if (!handled) {
      send(res, 404, { error: "接口不存在" });
    }
  } catch (error) {
    if (error instanceof BadRequest) {
      send(res, 400, { error: error.message });
      return;
    }
    send(res, 500, { error: "服务内部错误" });
    // 只记录错误消息本身，不输出请求体（可能含密钥）。
    console.error(`request failed: ${(error as Error).message}`);
  }
}

async function route(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ApiDeps,
): Promise<boolean> {
  const path = requestUrl(req).pathname;

  if (req.method === "GET" && path === "/api/model-config") {
    const stored = await readConfig(deps.home);
    send(res, 200, stored ? toView(stored) : null);
    return true;
  }

  if (req.method === "PUT" && path === "/api/model-config") {
    const parsed = validateConfigFields(await readJsonBody(req));
    if (!parsed.ok) {
      send(res, 400, { error: "配置校验失败", fields: parsed.fields });
      return true;
    }
    const existing = await readConfig(deps.home);
    const apiKey = parsed.value.apiKey ?? existing?.apiKey;
    if (!apiKey) {
      send(res, 400, {
        error: "配置校验失败",
        fields: { apiKey: "请输入密钥" },
      });
      return true;
    }
    const stored: StoredModelConfig = {
      baseUrl: parsed.value.baseUrl,
      modelId: parsed.value.modelId,
      apiKey,
      savedAt: new Date().toISOString(),
    };
    await writeConfig(deps.home, stored);
    send(res, 200, toView(stored));
    return true;
  }

  if (req.method === "POST" && path === "/api/model-config/check") {
    const record = asRecord(await readJsonBody(req));
    const baseUrl =
      typeof record.baseUrl === "string" ? record.baseUrl.trim() : "";
    if (baseUrl.length === 0 || !isHttpUrl(baseUrl)) {
      send(res, 400, {
        error: "配置校验失败",
        fields: { baseUrl: "API 地址必须是合法的 http(s) URL" },
      });
      return true;
    }
    const providedKey =
      typeof record.apiKey === "string" && record.apiKey.trim() !== ""
        ? record.apiKey.trim()
        : undefined;
    const existing = await readConfig(deps.home);
    const apiKey = providedKey ?? existing?.apiKey;
    if (!apiKey) {
      send(res, 400, {
        error: "没有可用的密钥",
        fields: { apiKey: "请输入密钥或先保存配置" },
      });
      return true;
    }
    const result = await checkConnectivity(
      baseUrl,
      apiKey,
      deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {},
    );
    send(res, 200, result);
    return true;
  }

  return false;
}
