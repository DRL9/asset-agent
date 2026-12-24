/** 密钥脱敏——只在服务端执行，原始密钥永不出服务端。 */
export function maskApiKey(key: string): string {
  if (key.length >= 8) {
    return `${key.slice(0, 3)}••••${key.slice(-4)}`;
  }
  return "••••";
}
