/** 与业务无关的通用纯函数（迁移自 v1.1.1 apps/server，注释规则不变）。 */

/** http(s) URL 校验（与 apps/web 的同名工具保持同步；上提共享包的触发点：
 *  出现第三个消费者或 V1.2 统一客户端/校验层）。 */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** 宽容地把 JSON 解析结果收窄为记录（非对象或 null 返回空记录）。 */
export function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

/** URL 规范化：去首尾空白与结尾斜杠。 */
export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "");
}
