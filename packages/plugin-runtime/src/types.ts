/** 插件声明：标识、依赖与提供的服务名。 */
export interface PluginDeclaration {
  readonly id: string;
  readonly dependencies?: readonly string[];
  readonly provides?: readonly string[];
}

/** 插件激活时拿到的操作句柄：查找依赖服务、注册自己的服务。 */
export interface Context {
  /** 查找服务；不存在时抛错（该插件激活失败）。 */
  getService<T>(name: string): T;
  /** 注册服务；同名冲突抛错。注册关系由运行时记账，供回滚与释放注销。 */
  registerService(name: string, service: unknown): void;
}

/** 插件实现：activate 注册服务；release 清理自建资源（须容忍激活失败后被调用）。 */
export interface Plugin {
  readonly declaration: PluginDeclaration;
  activate(context: Context): Promise<void> | void;
  release?(): Promise<void> | void;
}

/** 装配清单项：必需性属装配视角，不属插件。 */
export interface AssemblyEntry {
  readonly plugin: Plugin;
  readonly required: boolean;
}

export interface SkippedPlugin {
  readonly id: string;
  readonly required: boolean;
  readonly reason: string;
}

export interface StartupReport {
  readonly activated: readonly string[];
  readonly skipped: readonly SkippedPlugin[];
}

/** 必需插件失败：report 聚合全部非激活项与原因，一次报告。 */
export class StartupError extends Error {
  readonly report: StartupReport;

  constructor(report: StartupReport) {
    super(formatReport(report));
    this.name = "StartupError";
    this.report = report;
  }
}

function formatReport(report: StartupReport): string {
  const lines = report.skipped.map(
    (item) =>
      `  - ${item.id}${item.required ? "（必需）" : ""}: ${item.reason}`,
  );
  return `必需插件未激活：\n${lines.join("\n")}`;
}
