import type { IncomingMessage, ServerResponse } from "node:http";

/** HTTP 接入服务的服务名（宿主注册）。 */
export const SERVICE_HTTP = "http";

export interface RouteRegistration {
  readonly method: "GET" | "PUT" | "POST" | "DELETE";
  readonly path: string;
  handle(request: HttpRequest): Promise<HttpResponse>;
}

export interface HttpRequest {
  readonly method: string;
  readonly url: URL;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  /** 读取并解析 JSON 体：上限 64KB；超限/非法 JSON 抛 HttpBodyError。 */
  readJsonBody(): Promise<unknown>;
}

export interface HttpResponse {
  readonly status: number;
  readonly body?: unknown;
}

/** 请求体错误：适配层映射为 400。 */
export class HttpBodyError extends Error {}

export interface HttpService {
  registerRoute(route: RouteRegistration): void;
  /** 注销路由（不存在时无操作）；供插件 release 与激活失败回滚使用。 */
  unregisterRoute(method: string, path: string): void;
}

const MAX_BODY_BYTES = 64 * 1024;

/** 路由表：宿主创建并注册为服务；node:http 请求经 toRequestListener 翻译进契约。 */
export class RouteRegistry implements HttpService {
  readonly routes = new Map<string, RouteRegistration>();

  registerRoute(route: RouteRegistration): void {
    const key = `${route.method} ${route.path}`;
    if (this.routes.has(key)) {
      throw new Error(`路由冲突: ${key}`);
    }
    this.routes.set(key, route);
  }

  unregisterRoute(method: string, path: string): void {
    this.routes.delete(`${method} ${path}`);
  }

  toRequestListener(): (req: IncomingMessage, res: ServerResponse) => void {
    return (req, res) => {
      void handleRequest(this.routes, req, res);
    };
  }
}

async function handleRequest(
  routes: ReadonlyMap<string, RouteRegistration>,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", "http://localhost");
  const route = routes.get(`${method} ${url.pathname}`);
  try {
    if (!route) {
      writeJson(res, 404, { error: "接口不存在" });
      return;
    }
    const request: HttpRequest = {
      method,
      url,
      headers: req.headers,
      readJsonBody: () => readJsonBody(req),
    };
    const response = await route.handle(request);
    writeJson(res, response.status, response.body);
  } catch (error) {
    if (error instanceof HttpBodyError) {
      writeJson(res, 400, { error: error.message });
      return;
    }
    writeJson(res, 500, { error: "服务内部错误" });
    // 只记录错误消息本身，不输出请求体（可能含密钥）。
    console.error(`request failed: ${(error as Error).message}`);
  }
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpBodyError("请求体过大");
    }
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) {
    throw new HttpBodyError("请求体不是合法 JSON");
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpBodyError("请求体不是合法 JSON");
  }
}

function writeJson(res: ServerResponse, status: number, body: unknown): void {
  if (body === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}
