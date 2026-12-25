import { test } from "@playwright/test";

/**
 * 视觉验收证据采集：静态状态帧 + 交互帧（hover / focus / 主题过渡 / 进行中 / 错误态）。
 * 帧编号与 feature 的 visual-acceptance.md 清单一一对应。
 * 截图前等待让主题过渡（200ms）与 dev 模式样式注入完成；交互态等待控件过渡（120ms）。
 */
const DIR = "visual-captures";

async function settle(page: import("@playwright/test").Page): Promise<void> {
  await page.waitForTimeout(400);
}

test("视觉验收证据采集", async ({ page }) => {
  await page.route(
    "**/api/providers/openai/model-config/check",
    async (route) => {
      // 延迟响应让「正在验证连接…」的进行中态可被采集。
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.fulfill({ json: { ok: true, latencyMs: 238 } });
    },
  );

  // —— 静态帧（深色）——
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("heading", { name: "模型服务配置" }).waitFor();
  await settle(page);
  await page.screenshot({ path: `${DIR}/01-dark-empty.png`, fullPage: true });

  await page.getByLabel("API 地址").fill("https://api.deepseek.com/v1");
  await page.getByLabel("密钥").fill("sk-e2e-1234567890");
  await page.getByLabel("模型").fill("deepseek-chat");
  await page.getByRole("button", { name: "测试连接" }).click();
  await page.getByText("连接成功").waitFor();
  await settle(page);
  await page.screenshot({ path: `${DIR}/02-dark-success.png`, fullPage: true });

  await page.getByRole("button", { name: "保存" }).click();
  await page.getByText(/已保存 ·/).waitFor();
  await settle(page);
  await page.screenshot({ path: `${DIR}/03-dark-saved.png`, fullPage: true });

  // —— 静态帧（浅色）——
  await page.getByRole("button", { name: "切换到浅色主题" }).click();
  await page.locator("html[data-theme='light']").waitFor();
  await settle(page);
  await page.screenshot({ path: `${DIR}/04-light-saved.png`, fullPage: true });

  await page.reload();
  await page.getByText(/已保存（sk-••••7890），留空保持不变/).waitFor();
  await settle(page);
  await page.screenshot({
    path: `${DIR}/05-light-reloaded.png`,
    fullPage: true,
  });

  // —— 交互帧（浅色，卡片区域裁剪聚焦控件细节）——
  await page.getByRole("button", { name: "保存" }).hover();
  await page.waitForTimeout(200);
  await page
    .locator("form")
    .screenshot({ path: `${DIR}/06-light-hover-primary.png` });

  await page.getByRole("button", { name: "测试连接" }).hover();
  await page.waitForTimeout(200);
  await page
    .locator("form")
    .screenshot({ path: `${DIR}/07-light-hover-secondary.png` });

  await page.getByLabel("API 地址").focus();
  await page.waitForTimeout(100);
  await page
    .locator("form")
    .screenshot({ path: `${DIR}/08-light-focus-input.png` });

  await page.getByRole("button", { name: "保存" }).focus();
  await page.waitForTimeout(100);
  await page
    .locator("form")
    .screenshot({ path: `${DIR}/09-light-focus-button.png` });

  // —— 主题过渡帧（浅 → 深：中段 + 完成态）——
  await page.getByRole("button", { name: "切换到深色主题" }).click();
  await page.waitForTimeout(100);
  await page.screenshot({
    path: `${DIR}/10-theme-transition-mid.png`,
    fullPage: true,
  });
  await settle(page);
  await page.screenshot({
    path: `${DIR}/11-theme-settled-dark.png`,
    fullPage: true,
  });

  // —— 进行中态（深色，依赖延迟 route）——
  await page.getByRole("button", { name: "测试连接" }).click();
  await page.getByText("正在验证连接…").waitFor();
  await page.screenshot({
    path: `${DIR}/12-dark-check-running.png`,
    fullPage: true,
  });
  await page.getByText("连接成功").waitFor();

  // —— 校验错误态（深色）——
  await page.getByLabel("API 地址").fill("");
  await page.getByLabel("模型").fill("");
  await page.getByRole("button", { name: "保存" }).click();
  await page.getByText("请输入 API 地址").waitFor();
  await page.screenshot({
    path: `${DIR}/13-dark-validation-errors.png`,
    fullPage: true,
  });
});
