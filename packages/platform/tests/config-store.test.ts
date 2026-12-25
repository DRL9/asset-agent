import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, expect, test } from "vitest";

import {
  createFileConfigStore,
  resolveConfigHome,
} from "../src/config-store.ts";

let home: string | undefined;

afterEach(async () => {
  if (home) {
    await rm(home, { recursive: true, force: true });
    home = undefined;
  }
});

async function makeHome(): Promise<string> {
  home = await mkdtemp(path.join(tmpdir(), "asset-agent-platform-"));
  return home;
}

test("读写按域隔离", async () => {
  const dir = await makeHome();
  const store = createFileConfigStore(dir);
  await store.write("plugin-a", { name: "a" });
  await store.write("plugin-b", { name: "b" });
  expect(await store.read<{ name: string }>("plugin-a")).toEqual({ name: "a" });
  expect(await store.read<{ name: string }>("plugin-b")).toEqual({ name: "b" });
});

test("未写入的域返回 null", async () => {
  const store = createFileConfigStore(await makeHome());
  expect(await store.read("nothing")).toBeNull();
});

test("文件落在 plugins/ 下且权限私有", async () => {
  const dir = await makeHome();
  const store = createFileConfigStore(dir);
  await store.write("provider-openai", { baseUrl: "https://x" });
  const file = path.join(dir, "plugins", "provider-openai.json");
  const dirMode = (await stat(path.join(dir, "plugins"))).mode & 0o777;
  const fileMode = (await stat(file)).mode & 0o777;
  expect(dirMode).toBe(0o700);
  expect(fileMode).toBe(0o600);
  expect(JSON.parse(await readFile(file, "utf8"))).toEqual({
    baseUrl: "https://x",
  });
});

test("损坏文件按无配置处理", async () => {
  const dir = await makeHome();
  const store = createFileConfigStore(dir);
  await store.write("broken", { a: 1 });
  await writeFile(path.join(dir, "plugins", "broken.json"), "not-json", "utf8");
  expect(await store.read("broken")).toBeNull();
});

test("非法域名拒绝", async () => {
  const store = createFileConfigStore(await makeHome());
  await expect(store.read("../escape")).rejects.toThrow("非法配置域");
  await expect(store.write("Nope/Upper", {})).rejects.toThrow("非法配置域");
});

test("resolveConfigHome：env 优先，缺省用户主目录", () => {
  expect(resolveConfigHome("/tmp/x")).toBe("/tmp/x");
  expect(resolveConfigHome(undefined)).toContain(".asset-agent");
});
