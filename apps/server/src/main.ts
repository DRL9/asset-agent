import { createApp } from "./api.ts";
import { resolveConfigHome } from "./config-store.ts";

const host = process.env.AA_HOST ?? "0.0.0.0";
const port = Number(process.env.AA_PORT ?? 8787);
const home = resolveConfigHome(process.env.AA_HOME);

const server = createApp({ home });
server.listen(port, host, () => {
  console.log(
    `asset-agent server 已启动：http://${host}:${port}（配置目录 ${home}）`,
  );
});
