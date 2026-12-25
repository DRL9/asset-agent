import { defineConfig } from "@playwright/test";

/**
 * e2e 与日常 dev 环境完全隔离：
 * - Vite 独立实例跑 1430 端口，/api 代理指向 e2e 专用服务（AA_PROXY_TARGET）
 * - 服务跑 8899 端口，配置写入临时目录（AA_HOME），不触碰真实 ~/.asset-agent
 * - 不复用已在运行的服务，避免 e2e 读写真实配置
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:1430",
  },
  webServer: [
    {
      command:
        "AA_PROXY_TARGET=http://127.0.0.1:8899 pnpm exec vite --port 1430 --strictPort",
      url: "http://127.0.0.1:1430",
      reuseExistingServer: false,
    },
    {
      command: 'AA_PORT=8899 AA_HOME="$(mktemp -d)" node ../server/src/main.ts',
      url: "http://127.0.0.1:8899/api/providers/openai/model-config",
      reuseExistingServer: false,
    },
  ],
});
