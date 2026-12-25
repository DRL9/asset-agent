import { expect, test } from "vitest";

// 守卫自身的行为断言——顺带验证 setupFiles 接线（守卫未加载则真实出站，测试挂）。
test("网络守卫：未 stub 时非回环出站抛错", async () => {
  await expect(fetch("https://api.example.com/v1/models")).rejects.toThrow(
    /单测禁止真实网络/,
  );
});
