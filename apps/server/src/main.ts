/** 装配入口：环境解析 → 宿主启动 → HTTP 监听 → 优雅关闭。 */
import { resolveConfigHome } from "@asset-agent/platform";

import { createHost } from "./host.ts";

const host = process.env.AA_HOST ?? "0.0.0.0";
const port = Number(process.env.AA_PORT ?? 8787);
const home = resolveConfigHome(process.env.AA_HOME);

const { server, runtime } = createHost(home);

try {
  const report = await runtime.start();
  for (const item of report.skipped) {
    console.warn(`插件未激活: ${item.id}（${item.reason}）`);
  }
} catch (error) {
  // StartupError：聚合报告（全部非激活项与原因，必需项标记）
  console.error((error as Error).message);
  process.exit(1);
}

server.listen(port, host, () => {
  console.log(
    `asset-agent server 已启动：http://${host}:${port}（配置目录 ${home}）`,
  );
});

async function shutdown(): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await runtime.stop();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
