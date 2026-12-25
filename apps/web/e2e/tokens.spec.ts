import { expect, test } from "@playwright/test";

/**
 * Design token 计算样式精确断言——无模型的设计值回归守卫。
 * 断言值为设计常量：token 有意变更时同步更新此处（这正是守卫的意义：拦住无意的偏移）。
 */
test("token 应用值在两主题下符合设计", async ({ page }) => {
  await page.route("**/api/providers/openai/model-config/check", (route) =>
    route.fulfill({ json: { ok: true, latencyMs: 238 } }),
  );

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("heading", { name: "模型服务配置" }).waitFor();
  await page.waitForTimeout(300);

  // 浅色（书房）：暖纸白底、米色输入框、深墨青实心按钮、衬线标题
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  ).toBe("rgb(250, 248, 244)");
  expect(
    await page.evaluate(
      () => getComputedStyle(document.querySelector("h1")!).fontFamily,
    ),
  ).toContain("Songti SC");
  const input = page.getByLabel("API 地址");
  expect(
    await input.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");
  const save = page.getByRole("button", { name: "保存" });
  expect(
    await save.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(13, 93, 102)");

  // 深色（终端）：近黑深蓝底、凹陷输入框、亮青实心按钮
  await page.getByRole("button", { name: "切换到深色主题" }).click();
  await page.waitForTimeout(400);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  ).toBe("rgb(16, 21, 29)");
  expect(
    await input.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(12, 17, 26)");
  expect(
    await save.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(79, 184, 191)");

  // 延迟数字等宽、成功态语义色（深色）
  await page.getByLabel("API 地址").fill("https://api.deepseek.com/v1");
  await page.getByLabel("密钥").fill("sk-e2e-1234567890");
  await page.getByLabel("模型").fill("deepseek-chat");
  await page.getByRole("button", { name: "测试连接" }).click();
  const latency = page.getByText("238ms");
  await latency.waitFor();
  expect(
    await latency.evaluate((el) => getComputedStyle(el).fontFamily),
  ).toContain("SF Mono");
  expect(
    await latency.evaluate((el) => getComputedStyle(el.parentElement!).color),
  ).toBe("rgb(63, 191, 126)");
});
