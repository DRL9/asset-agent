/** 与业务无关的通用工具函数。 */

/** http(s) URL 校验（与 apps/server/src/utils.ts 的同名工具保持同步；上提共享包的
 *  触发点：出现第三个消费者或 V1.2 统一客户端/校验层）。 */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
