import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

/** 配置域存储服务的服务名（宿主注册）。 */
export const SERVICE_CONFIG_STORE = "config-store";

export interface ConfigStoreService {
  /** domain＝插件 id；域间互不感知。 */
  read<T>(domain: string): Promise<T | null>;
  write<T>(domain: string, value: T): Promise<void>;
}

const DOMAIN_PATTERN = /^[a-z0-9-]+$/;
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

export function resolveConfigHome(envHome: string | undefined): string {
  return envHome ?? path.join(homedir(), ".asset-agent");
}

/** 文件域实现：`${home}/plugins/<domain>.json`，目录 0700、文件 0600（chmod 兜底）。 */
export function createFileConfigStore(home: string): ConfigStoreService {
  const pluginsDir = () => path.join(home, "plugins");
  const fileOf = (domain: string): string => {
    if (!DOMAIN_PATTERN.test(domain)) {
      throw new Error(`非法配置域: "${domain}"`);
    }
    return path.join(pluginsDir(), `${domain}.json`);
  };
  return {
    async read<T>(domain: string): Promise<T | null> {
      let raw: string;
      try {
        raw = await readFile(fileOf(domain), "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          return null;
        }
        throw error;
      }
      try {
        return JSON.parse(raw) as T;
      } catch {
        // 损坏文件按无配置处理，下次写入覆盖修复。
        return null;
      }
    },
    async write<T>(domain: string, value: T): Promise<void> {
      await mkdir(pluginsDir(), { recursive: true, mode: DIR_MODE });
      const file = fileOf(domain);
      await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      // writeFile 的 mode 只在创建时生效，显式 chmod 兜底已存在文件。
      await chmod(file, FILE_MODE);
    },
  };
}
