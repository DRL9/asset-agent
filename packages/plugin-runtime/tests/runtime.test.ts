import { describe, expect, test, vi } from "vitest";

import { createRuntime } from "../src/runtime.ts";
import { StartupError } from "../src/types.ts";
import type { AssemblyEntry, Context, Plugin } from "../src/types.ts";

interface PluginOptions {
  id?: string;
  provides?: readonly string[];
  dependencies?: readonly string[];
  activate?: (context: Context) => Promise<void> | void;
  release?: () => Promise<void> | void;
}

function makePlugin(options: PluginOptions = {}): Plugin {
  return {
    declaration: {
      id: options.id ?? "test-plugin",
      dependencies: options.dependencies,
      provides: options.provides,
    },
    activate: options.activate ?? (() => {}),
    release: options.release,
  };
}

function entry(plugin: Plugin, required = false): AssemblyEntry {
  return { plugin, required };
}

describe("装配与激活", () => {
  test("按拓扑序激活（清单顺序不决定依赖顺序）", async () => {
    const order: string[] = [];
    const consumer = makePlugin({
      id: "consumer",
      dependencies: ["a", "b"],
      provides: ["c"],
      activate: (context) => {
        order.push("consumer");
        context.registerService("c", {});
      },
    });
    const a = makePlugin({
      id: "a",
      provides: ["a"],
      activate: (context) => {
        order.push("a");
        context.registerService("a", {});
      },
    });
    const b = makePlugin({
      id: "b",
      provides: ["b"],
      activate: (context) => {
        order.push("b");
        context.registerService("b", {});
      },
    });

    const runtime = createRuntime(
      [consumer, b, a].map((plugin) => entry(plugin)),
    );
    const report = await runtime.start();
    // 依赖驱动：consumer 最后；无依赖的 b、a 同层按清单顺序
    expect(report.activated).toEqual(["b", "a", "consumer"]);
    expect(order).toEqual(["b", "a", "consumer"]);
    await runtime.stop();
  });

  test("宿主服务在激活前注册，插件经 ctx 消费", async () => {
    const seen: unknown[] = [];
    const plugin = makePlugin({
      dependencies: ["http"],
      activate: (context) => {
        seen.push(context.getService("http"));
      },
    });
    const runtime = createRuntime([entry(plugin)]);
    runtime.registerService("http", { kind: "http" });
    await runtime.start();
    expect(seen).toEqual([{ kind: "http" }]);
    await runtime.stop();
  });

  test("注册的服务可被宿主与后续插件查找", async () => {
    const plugin = makePlugin({
      provides: ["provider"],
      activate: (context) => {
        context.registerService("provider", { name: "openai" });
      },
    });
    const runtime = createRuntime([entry(plugin)]);
    await runtime.start();
    expect(runtime.getService<{ name: string }>("provider")).toEqual({
      name: "openai",
    });
    await runtime.stop();
  });
});

describe("两级失败语义", () => {
  test("可选插件激活失败：跳过并报告，其余照常", async () => {
    const failing = makePlugin({
      id: "failing",
      activate: () => {
        throw new Error("boom");
      },
    });
    const healthy = makePlugin({
      id: "healthy",
      provides: ["x"],
      activate: (context) => {
        context.registerService("x", {});
      },
    });
    const runtime = createRuntime([entry(failing), entry(healthy)]);
    const report = await runtime.start();
    expect(report.activated).toEqual(["healthy"]);
    expect(report.skipped).toEqual([
      { id: "failing", required: false, reason: "激活失败: boom" },
    ]);
    await runtime.stop();
  });

  test("必需插件失败：抛 StartupError，聚合全部非激活项", async () => {
    const requiredFailing = makePlugin({
      id: "required-failing",
      activate: () => {
        throw new Error("boom");
      },
    });
    const optionalMissing = makePlugin({
      id: "optional-missing",
      dependencies: ["ghost"],
    });
    const runtime = createRuntime([
      entry(requiredFailing, true),
      entry(optionalMissing),
    ]);
    await expect(runtime.start()).rejects.toThrow(StartupError);
    try {
      await createRuntime([
        entry(requiredFailing, true),
        entry(optionalMissing),
      ]).start();
    } catch (error) {
      const report = (error as StartupError).report;
      expect(report.skipped).toHaveLength(2);
      expect(report.skipped[0]).toMatchObject({
        id: "required-failing",
        required: true,
      });
      expect(report.skipped[1]).toMatchObject({
        id: "optional-missing",
        required: false,
      });
      expect((error as Error).message).toContain("（必需）");
      expect((error as Error).message).toContain("缺失依赖服务: ghost");
    }
  });

  test("级联：可选插件失败后，其依赖者跳过", async () => {
    const failing = makePlugin({
      id: "failing",
      provides: ["x"],
      activate: () => {
        throw new Error("boom");
      },
    });
    const dependent = makePlugin({ id: "dependent", dependencies: ["x"] });
    const runtime = createRuntime([entry(failing), entry(dependent, true)]);
    await expect(runtime.start()).rejects.toThrow(StartupError);
  });

  test("循环依赖：双方跳过并报告", async () => {
    const a = makePlugin({ id: "a", provides: ["s1"], dependencies: ["s2"] });
    const b = makePlugin({ id: "b", provides: ["s2"], dependencies: ["s1"] });
    const runtime = createRuntime([entry(a, true), entry(b)]);
    await expect(runtime.start()).rejects.toThrow(StartupError);
  });
});

describe("回滚与释放", () => {
  test("激活中途失败：已注册服务注销、release 被调用（当它没来过）", async () => {
    const release = vi.fn();
    const plugin = makePlugin({
      id: "partial",
      provides: ["partial-service"],
      activate: (context) => {
        context.registerService("partial-service", {});
        throw new Error("late boom");
      },
      release,
    });
    const runtime = createRuntime([entry(plugin)]);
    const report = await runtime.start();
    expect(report.skipped[0]?.reason).toContain("late boom");
    expect(release).toHaveBeenCalledTimes(1);
    expect(() => runtime.getService("partial-service")).toThrow(
      '服务不存在: "partial-service"',
    );
  });

  test("provides 声明未注册：视为激活失败并回滚", async () => {
    const release = vi.fn();
    const plugin = makePlugin({
      id: "liar",
      provides: ["promised"],
      activate: () => {},
      release,
    });
    const runtime = createRuntime([entry(plugin, true)]);
    await expect(runtime.start()).rejects.toThrow(/声明的服务未注册: promised/);
    expect(release).toHaveBeenCalledTimes(1);
  });

  test("服务名冲突：后注册者激活失败", async () => {
    const first = makePlugin({
      id: "first",
      provides: ["dup"],
      activate: (context) => {
        context.registerService("dup", { from: "first" });
      },
    });
    const second = makePlugin({
      id: "second",
      provides: ["dup"],
      activate: (context) => {
        context.registerService("dup", { from: "second" });
      },
    });
    const runtime = createRuntime([entry(first), entry(second)]);
    const report = await runtime.start();
    expect(report.activated).toEqual(["first"]);
    expect(report.skipped[0]?.reason).toContain("服务名冲突");
    expect(runtime.getService<{ from: string }>("dup")).toEqual({
      from: "first",
    });
    await runtime.stop();
  });

  test("stop 逆序释放并注销服务；宿主服务保留", async () => {
    const order: string[] = [];
    const a = makePlugin({
      id: "a",
      provides: ["sa"],
      activate: (context) => context.registerService("sa", {}),
      release: () => {
        order.push("a");
      },
    });
    const b = makePlugin({
      id: "b",
      provides: ["sb"],
      activate: (context) => context.registerService("sb", {}),
      release: () => {
        order.push("b");
      },
    });
    const runtime = createRuntime([entry(a), entry(b)]);
    runtime.registerService("http", {});
    await runtime.start();
    await runtime.stop();
    expect(order).toEqual(["b", "a"]);
    expect(() => runtime.getService("sa")).toThrow();
    expect(() => runtime.getService("sb")).toThrow();
    expect(runtime.getService("http")).toEqual({});
  });
});

describe("服务枚举", () => {
  test("全量枚举含宿主服务，排序稳定", async () => {
    const late = makePlugin({
      id: "late",
      provides: ["provider:b"],
      activate: (context) => context.registerService("provider:b", {}),
    });
    const early = makePlugin({
      id: "early",
      provides: ["provider:a"],
      activate: (context) => context.registerService("provider:a", {}),
    });
    const runtime = createRuntime([entry(late), entry(early)]);
    runtime.registerService("http", {});
    await runtime.start();
    expect(runtime.listServices()).toEqual([
      "http",
      "provider:a",
      "provider:b",
    ]);
    await runtime.stop();
  });

  test("前缀过滤用于同类服务发现（如 provider:*）", async () => {
    const provider = makePlugin({
      id: "provider-x",
      provides: ["provider:x"],
      activate: (context) => context.registerService("provider:x", {}),
    });
    const other = makePlugin({
      id: "other",
      provides: ["unrelated"],
      activate: (context) => context.registerService("unrelated", {}),
    });
    const runtime = createRuntime([entry(provider), entry(other)]);
    runtime.registerService("http", {});
    await runtime.start();
    expect(runtime.listServices("provider:")).toEqual(["provider:x"]);
    expect(runtime.listServices("nope:")).toEqual([]);
    await runtime.stop();
  });

  test("回滚与停止后，插件服务退出枚举；宿主服务保留", async () => {
    const first = makePlugin({
      id: "first",
      provides: ["provider:a"],
      activate: (context) => context.registerService("provider:a", {}),
    });
    const conflicting = makePlugin({
      id: "conflicting",
      provides: ["provider:a"],
      activate: (context) => context.registerService("provider:a", {}),
    });
    const runtime = createRuntime([entry(first), entry(conflicting)]);
    runtime.registerService("http", {});
    await runtime.start();
    // 冲突者回滚：只有先注册者的服务在枚举中
    expect(runtime.listServices("provider:")).toEqual(["provider:a"]);
    await runtime.stop();
    expect(runtime.listServices()).toEqual(["http"]);
  });
});

describe("运行时状态守卫", () => {
  test("宿主服务须在激活前注册", async () => {
    const runtime = createRuntime([]);
    await runtime.start();
    expect(() => runtime.registerService("late", {})).toThrow(
      "宿主服务须在插件激活前注册",
    );
  });

  test("重复启动被拒绝", async () => {
    const runtime = createRuntime([]);
    await runtime.start();
    await expect(runtime.start()).rejects.toThrow("runtime 已启动");
  });
});
