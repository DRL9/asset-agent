import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { maskApiKey } from "./mask.ts";

/** 落盘的完整配置（含原始密钥，仅存在于服务端）。 */
export interface StoredModelConfig {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly modelId: string;
  readonly savedAt: string;
}

/** 对外暴露的配置视图——密钥只以脱敏形式出现。 */
export interface ModelConfigView {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly savedAt: string;
  readonly apiKeyMasked: string;
}

const FILE_NAME = "model-config.json";
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

export function resolveConfigHome(envHome: string | undefined): string {
  return envHome ?? path.join(homedir(), ".asset-agent");
}

function configPath(home: string): string {
  return path.join(home, FILE_NAME);
}

export async function readConfig(
  home: string,
): Promise<StoredModelConfig | null> {
  let raw: string;
  try {
    raw = await readFile(configPath(home), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return parseStored(parsed);
}

/** 结构不合法的文件按无配置处理，下次保存覆盖修复。 */
function parseStored(value: unknown): StoredModelConfig | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.baseUrl !== "string" ||
    typeof record.apiKey !== "string" ||
    typeof record.modelId !== "string" ||
    typeof record.savedAt !== "string"
  ) {
    return null;
  }
  return {
    baseUrl: record.baseUrl,
    apiKey: record.apiKey,
    modelId: record.modelId,
    savedAt: record.savedAt,
  };
}

export async function writeConfig(
  home: string,
  config: StoredModelConfig,
): Promise<void> {
  await mkdir(home, { recursive: true, mode: DIR_MODE });
  const file = configPath(home);
  await writeFile(file, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  // writeFile 的 mode 只在创建时生效，显式 chmod 兜底已存在文件。
  await chmod(file, FILE_MODE);
}

export function toView(config: StoredModelConfig): ModelConfigView {
  return {
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    savedAt: config.savedAt,
    apiKeyMasked: maskApiKey(config.apiKey),
  };
}
