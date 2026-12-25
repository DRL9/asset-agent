/** 装配清单：装哪些插件、谁是必需的。
 *  数据形态进入运行时——将来换成配置文件或目录扫描，运行时零改动（演进承诺）。 */
import type { AssemblyEntry } from "@asset-agent/plugin-runtime";
import { createProviderOpenaiPlugin } from "@asset-agent/provider-openai";

export function createAssembly(): readonly AssemblyEntry[] {
  return [{ plugin: createProviderOpenaiPlugin(), required: true }];
}
