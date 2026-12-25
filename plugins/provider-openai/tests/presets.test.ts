import { expect, test } from "vitest";

import { presets } from "../src/presets.ts";

test("四家预设提供商：名称、默认地址与唯一 id", () => {
  expect(presets.map((preset) => preset.id)).toEqual([
    "deepseek",
    "openai",
    "moonshot",
    "qwen",
  ]);
  for (const preset of presets) {
    expect(preset.name.length).toBeGreaterThan(0);
    expect(preset.baseUrl).toMatch(/^https:\/\//);
  }
  expect(new Set(presets.map((preset) => preset.baseUrl)).size).toBe(
    presets.length,
  );
});
