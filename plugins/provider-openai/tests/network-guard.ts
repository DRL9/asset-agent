/** 单测网络守卫：本机回环放行（测试驱动被测服务），其余出站一律抛错——
 *  「单测不依赖外部网络」由约定变结构。需要伪造出站时 vi.stubGlobal("fetch", …)，
 *  vi.unstubAllGlobals() 会恢复到守卫本身。 */
type FetchInput = Parameters<typeof globalThis.fetch>[0];

const realFetch = globalThis.fetch;

globalThis.fetch = async (
  input: FetchInput,
  init?: RequestInit,
): Promise<Response> => {
  const url = String(input);
  if (
    url.startsWith("http://127.0.0.1") ||
    url.startsWith("http://localhost")
  ) {
    return realFetch(input, init);
  }
  throw new Error(
    `单测禁止真实网络访问: ${url}（伪造出站请 vi.stubGlobal("fetch", …)）`,
  );
};
