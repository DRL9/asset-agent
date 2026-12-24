import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, expect, test } from "vitest";

import {
  readConfig,
  toView,
  writeConfig,
  type StoredModelConfig,
} from "../src/config-store.ts";

let home: string | undefined;

afterEach(async () => {
  if (home) {
    await rm(home, { recursive: true, force: true });
    home = undefined;
  }
});

async function makeHome(): Promise<string> {
  home = await mkdtemp(path.join(tmpdir(), "asset-agent-test-"));
  return home;
}

const SAMPLE: StoredModelConfig = {
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "sk-test-1234567890",
  modelId: "deepseek-chat",
  savedAt: "2026-12-24T00:00:00.000Z",
};

test("未保存过配置时读取返回 null", async () => {
  expect(await readConfig(await makeHome())).toBeNull();
});

test("保存后可读回同一份配置", async () => {
  const dir = await makeHome();
  await writeConfig(dir, SAMPLE);
  expect(await readConfig(dir)).toEqual(SAMPLE);
});

test("配置目录与文件使用私有权限", async () => {
  const dir = await makeHome();
  await writeConfig(dir, SAMPLE);
  const dirMode = (await stat(dir)).mode & 0o777;
  const fileMode =
    (await stat(path.join(dir, "model-config.json"))).mode & 0o777;
  expect(dirMode).toBe(0o700);
  expect(fileMode).toBe(0o600);
});

test("视图只包含脱敏密钥", () => {
  const view = toView(SAMPLE);
  expect(view.apiKeyMasked).toBe("sk-••••7890");
  expect(view.baseUrl).toBe(SAMPLE.baseUrl);
  expect(view.modelId).toBe(SAMPLE.modelId);
  expect(JSON.stringify(view)).not.toContain(SAMPLE.apiKey);
});

test("损坏的配置文件按无配置处理", async () => {
  const dir = await makeHome();
  const { writeFile } = await import("node:fs/promises");
  await writeFile(path.join(dir, "model-config.json"), "not-json", "utf8");
  expect(await readConfig(dir)).toBeNull();
});
