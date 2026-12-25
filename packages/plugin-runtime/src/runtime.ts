import { StartupError } from "./types.ts";
import type {
  AssemblyEntry,
  Context,
  Plugin,
  SkippedPlugin,
  StartupReport,
} from "./types.ts";

export interface Runtime {
  /** 宿主在激活前注册平台服务；启动后拒绝。 */
  registerService(name: string, service: unknown): void;
  /** 装配：拓扑排序 → 按序激活（失败回滚）→ 聚合审计。必需失败抛 StartupError。 */
  start(): Promise<StartupReport>;
  getService<T>(name: string): T;
  /** 枚举已注册服务名（排序稳定）；前缀过滤用于同类服务发现（如 provider:*）。 */
  listServices(prefix?: string): string[];
  /** 逆序释放插件（注销其服务＋调 release）；宿主服务不动。 */
  stop(): Promise<void>;
}

interface Registration {
  readonly owner: string;
  readonly name: string;
  readonly service: unknown;
}

const HOST_OWNER = "__host__";

/** 装配清单以数据形式进入运行时：来源（代码字面量/配置文件/目录扫描）可替换，运行时不感知。 */
export function createRuntime(entries: readonly AssemblyEntry[]): Runtime {
  const registrations: Registration[] = [];
  const services = new Map<string, Registration>();
  const activatedIds: string[] = [];
  const skipped: SkippedPlugin[] = [];
  const releaseOrder: Plugin[] = [];
  let started = false;
  let stopped = false;

  function register(owner: string, name: string, service: unknown): void {
    const existing = services.get(name);
    if (existing) {
      throw new Error(`服务名冲突: "${name}"（${existing.owner} 与 ${owner}）`);
    }
    const registration: Registration = { owner, name, service };
    registrations.push(registration);
    services.set(name, registration);
  }

  function unregisterOwned(owner: string): void {
    for (let i = registrations.length - 1; i >= 0; i -= 1) {
      if (registrations[i].owner === owner) {
        services.delete(registrations[i].name);
        registrations.splice(i, 1);
      }
    }
  }

  function makeContext(plugin: Plugin): Context {
    return {
      getService<T>(name: string): T {
        const registration = services.get(name);
        if (!registration) {
          throw new Error(`服务不存在: "${name}"`);
        }
        return registration.service as T;
      },
      registerService(name: string, service: unknown): void {
        register(plugin.declaration.id, name, service);
      },
    };
  }

  /** 激活失败后回滚：注销已注册服务＋调 release（当它没来过）。 */
  async function rollback(plugin: Plugin): Promise<void> {
    unregisterOwned(plugin.declaration.id);
    try {
      await plugin.release?.();
    } catch {
      // 回滚期间的释放错误不掩盖激活失败原因。
    }
  }

  function topoSort(
    pending: readonly AssemblyEntry[],
    hostServiceNames: readonly string[],
  ): { ordered: AssemblyEntry[]; cyclic: AssemblyEntry[] } {
    const ordered: AssemblyEntry[] = [];
    const deferred = [...pending];
    const satisfied = new Set<string>(hostServiceNames);
    let progressed = true;
    while (deferred.length > 0 && progressed) {
      progressed = false;
      for (let i = 0; i < deferred.length;) {
        const declaration = deferred[i].plugin.declaration;
        const deps = declaration.dependencies ?? [];
        // 只等待「剩余插件能提供」的依赖；无人提供的留给激活期检查（跳过）
        const waiting = deps.filter(
          (dep) =>
            !satisfied.has(dep) &&
            deferred.some((other) =>
              (other.plugin.declaration.provides ?? []).includes(dep),
            ),
        );
        if (waiting.length === 0) {
          const [entry] = deferred.splice(i, 1);
          ordered.push(entry);
          for (const provided of declaration.provides ?? []) {
            satisfied.add(provided);
          }
          progressed = true;
        } else {
          i += 1;
        }
      }
    }
    return { ordered, cyclic: deferred };
  }

  const runtime: Runtime = {
    registerService(name: string, service: unknown): void {
      if (started) {
        throw new Error("宿主服务须在插件激活前注册");
      }
      register(HOST_OWNER, name, service);
    },

    getService<T>(name: string): T {
      const registration = services.get(name);
      if (!registration) {
        throw new Error(`服务不存在: "${name}"`);
      }
      return registration.service as T;
    },

    listServices(prefix?: string): string[] {
      return [...services.keys()]
        .filter((name) => prefix === undefined || name.startsWith(prefix))
        .sort();
    },

    async start(): Promise<StartupReport> {
      if (started) {
        throw new Error("runtime 已启动");
      }
      started = true;

      const { ordered, cyclic } = topoSort(entries, [...services.keys()]);
      for (const entry of cyclic) {
        skipped.push({
          id: entry.plugin.declaration.id,
          required: entry.required,
          reason: "依赖循环（无法拓扑排序）",
        });
      }

      for (const entry of ordered) {
        const { plugin } = entry;
        const declaration = plugin.declaration;
        const missingDeps = (declaration.dependencies ?? []).filter(
          (name) => !services.has(name),
        );
        if (missingDeps.length > 0) {
          skipped.push({
            id: declaration.id,
            required: entry.required,
            reason: `缺失依赖服务: ${missingDeps.join(", ")}`,
          });
          continue;
        }
        try {
          await plugin.activate(makeContext(plugin));
          const missingProvides = (declaration.provides ?? []).filter(
            (name) =>
              !services.has(name) ||
              services.get(name)?.owner !== declaration.id,
          );
          if (missingProvides.length > 0) {
            throw new Error(`声明的服务未注册: ${missingProvides.join(", ")}`);
          }
        } catch (error) {
          await rollback(plugin);
          skipped.push({
            id: declaration.id,
            required: entry.required,
            reason: `激活失败: ${(error as Error).message}`,
          });
          continue;
        }
        activatedIds.push(declaration.id);
        releaseOrder.push(plugin);
      }

      const report: StartupReport = { activated: activatedIds, skipped };
      if (skipped.some((item) => item.required)) {
        throw new StartupError(report);
      }
      return report;
    },

    async stop(): Promise<void> {
      if (stopped) {
        return;
      }
      stopped = true;
      for (let i = releaseOrder.length - 1; i >= 0; i -= 1) {
        const plugin = releaseOrder[i];
        unregisterOwned(plugin.declaration.id);
        await plugin.release?.();
      }
      releaseOrder.length = 0;
      activatedIds.length = 0;
    },
  };

  return runtime;
}
