import { expect, test, type Page } from "@playwright/test";

/** 连通性验证在浏览器层拦截——e2e 不访问外部网络、不使用真实密钥。 */
async function stubCheck(
  page: Page,
  body: Record<string, unknown>,
): Promise<void> {
  await page.route("**/api/providers/openai/model-config/check", (route) =>
    route.fulfill({ json: body }),
  );
}

async function fillForm(page: Page): Promise<void> {
  await page.getByLabel("API 地址").fill("https://api.deepseek.com/v1");
  await page.getByLabel("密钥").fill("sk-e2e-1234567890");
  await page.getByLabel("模型").fill("deepseek-chat");
}

test("空态引导与必填校验", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "模型服务配置" }),
  ).toBeVisible();
  await expect(
    page.getByText("填写模型服务的连接信息，保存后即可开始使用。"),
  ).toBeVisible();

  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("请输入 API 地址")).toBeVisible();
  await expect(page.getByText("请输入密钥")).toBeVisible();
  await expect(page.getByText("请输入模型标识")).toBeVisible();
});

test("连通性成功显示延迟，保存后刷新回显并脱敏", async ({ page }) => {
  await stubCheck(page, { ok: true, latencyMs: 238 });
  await page.goto("/");
  await fillForm(page);

  await page.getByRole("button", { name: "测试连接" }).click();
  await expect(page.getByText("连接成功")).toBeVisible();
  await expect(page.getByText("238ms")).toBeVisible();

  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText(/已保存 ·/)).toBeVisible();
  // 配置经真实服务落盘（e2e 专用 AA_HOME），刷新后回显。
  await page.reload();
  await expect(page.getByLabel("API 地址")).toHaveValue(
    "https://api.deepseek.com/v1",
  );
  await expect(page.getByLabel("模型")).toHaveValue("deepseek-chat");
  await expect(
    page.getByText(/已保存（sk-••••7890），留空保持不变/),
  ).toBeVisible();
  await expect(page.getByText("填写模型服务的连接信息")).toBeHidden();
});

test("连通性失败展示错误信息与重试引导", async ({ page }) => {
  await stubCheck(page, {
    ok: false,
    error: { kind: "http", message: "模型服务返回 401" },
  });
  await page.goto("/");
  await fillForm(page);

  await page.getByRole("button", { name: "测试连接" }).click();
  await expect(page.getByText("模型服务返回 401")).toBeVisible();
  await expect(page.getByText("请检查地址与密钥后重试。")).toBeVisible();
});

test("主题切换即时生效并持久", async ({ page }) => {
  await page.goto("/");
  const initial = await page.locator("html").getAttribute("data-theme");
  expect(initial === "light" || initial === "dark").toBe(true);

  await page.getByRole("button", { name: "切换到深色主题" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
