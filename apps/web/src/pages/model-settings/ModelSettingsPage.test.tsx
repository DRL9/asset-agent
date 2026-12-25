import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";

import { ModelSettingsPage } from "./ModelSettingsPage.tsx";
import {
  ApiError,
  type ModelConfigApi,
  type ModelConfigView,
} from "./services/model-config-api.ts";

const SAVED_VIEW: ModelConfigView = {
  baseUrl: "https://api.deepseek.com/v1",
  modelId: "deepseek-chat",
  savedAt: "2026-12-24T10:30:00.000Z",
  apiKeyMasked: "sk-••••7890",
};

function makeApi(overrides: Partial<ModelConfigApi> = {}): ModelConfigApi {
  return {
    listProviders: () => Promise.resolve([{ id: "openai" }]),
    loadConfig: () => Promise.resolve(null),
    saveConfig: () => {
      throw new Error("unexpected save");
    },
    check: () => {
      throw new Error("unexpected check");
    },
    ...overrides,
  };
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    screen.getByLabelText("API 地址"),
    "https://api.deepseek.com/v1",
  );
  await user.type(screen.getByLabelText("密钥"), "sk-test-1234567890");
  await user.type(screen.getByLabelText("模型"), "deepseek-chat");
}

test("空表单与引导文案", async () => {
  render(<ModelSettingsPage api={makeApi()} />);
  expect(
    await screen.findByRole("heading", { name: "模型服务配置" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("填写模型服务的连接信息，保存后即可开始使用。"),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("API 地址")).toHaveValue("");
  expect(screen.queryByText(/已保存/)).not.toBeInTheDocument();
});

test("回显已保存配置并脱敏展示密钥提示", async () => {
  render(
    <ModelSettingsPage
      api={makeApi({ loadConfig: () => Promise.resolve(SAVED_VIEW) })}
    />,
  );
  await screen.findByDisplayValue("https://api.deepseek.com/v1");
  expect(screen.getByLabelText("模型")).toHaveValue("deepseek-chat");
  expect(screen.getByLabelText("密钥")).toHaveValue("");
  expect(
    screen.getByText(`已保存（${SAVED_VIEW.apiKeyMasked}），留空保持不变`),
  ).toBeInTheDocument();
});

test("空提交时显示全部必填错误", async () => {
  const user = userEvent.setup();
  render(<ModelSettingsPage api={makeApi()} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByText("请输入 API 地址")).toBeInTheDocument();
  expect(screen.getByText("请输入密钥")).toBeInTheDocument();
  expect(screen.getByText("请输入模型标识")).toBeInTheDocument();
});

test("非法地址显示格式错误", async () => {
  const user = userEvent.setup();
  render(<ModelSettingsPage api={makeApi()} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await user.type(screen.getByLabelText("API 地址"), "not-a-url");
  await user.type(screen.getByLabelText("密钥"), "sk-test");
  await user.type(screen.getByLabelText("模型"), "m");
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(
    await screen.findByText("API 地址必须是合法的 http(s) URL"),
  ).toBeInTheDocument();
});

test("测试连接成功显示延迟数字", async () => {
  const user = userEvent.setup();
  const api = makeApi({
    check: () => Promise.resolve({ ok: true, latencyMs: 238 } as const),
  });
  render(<ModelSettingsPage api={api} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await fillValidForm(user);
  await user.click(screen.getByRole("button", { name: "测试连接" }));
  expect(await screen.findByText(/连接成功/)).toBeInTheDocument();
  expect(screen.getByText("238ms")).toBeInTheDocument();
});

test("修改表单后清除过期的连接结果", async () => {
  const user = userEvent.setup();
  const api = makeApi({
    check: () => Promise.resolve({ ok: true, latencyMs: 238 } as const),
  });
  render(<ModelSettingsPage api={api} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await fillValidForm(user);
  await user.click(screen.getByRole("button", { name: "测试连接" }));
  await screen.findByText(/连接成功/);
  await user.type(screen.getByLabelText("模型"), "-v2");
  expect(screen.queryByText(/连接成功/)).not.toBeInTheDocument();
});

test("测试连接失败显示错误信息与重试引导", async () => {
  const user = userEvent.setup();
  const api = makeApi({
    check: () =>
      Promise.resolve({
        ok: false,
        error: { kind: "http", message: "模型服务返回 401" },
      } as const),
  });
  render(<ModelSettingsPage api={api} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await fillValidForm(user);
  await user.click(screen.getByRole("button", { name: "测试连接" }));
  expect(await screen.findByText("模型服务返回 401")).toBeInTheDocument();
  expect(screen.getByText("请检查地址与密钥后重试。")).toBeInTheDocument();
});

test("保存成功后显示已保存并清空密钥输入", async () => {
  const user = userEvent.setup();
  const api = makeApi({ saveConfig: () => Promise.resolve(SAVED_VIEW) });
  render(<ModelSettingsPage api={api} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await fillValidForm(user);
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(screen.getByText(/已保存 ·/)).toBeInTheDocument());
  expect(screen.getByLabelText("密钥")).toHaveValue("");
  expect(
    screen.getByText(`已保存（${SAVED_VIEW.apiKeyMasked}），留空保持不变`),
  ).toBeInTheDocument();
});

test("保存时密钥留空则不提交密钥字段（经发现到的提供商保存）", async () => {
  const user = userEvent.setup();
  const savedInput: unknown[] = [];
  const savedProviderIds: string[] = [];
  const api = makeApi({
    loadConfig: () => Promise.resolve(SAVED_VIEW),
    saveConfig: (providerId, input) => {
      savedProviderIds.push(providerId);
      savedInput.push(input);
      return Promise.resolve(SAVED_VIEW);
    },
  });
  render(<ModelSettingsPage api={api} />);
  await screen.findByDisplayValue("https://api.deepseek.com/v1");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByText(/已保存 ·/);
  expect(savedProviderIds).toEqual(["openai"]);
  expect(savedInput).toEqual([
    { baseUrl: SAVED_VIEW.baseUrl, modelId: SAVED_VIEW.modelId },
  ]);
});

test("保存 400 时字段错误就地展示", async () => {
  const user = userEvent.setup();
  const api = makeApi({
    saveConfig: () => {
      throw new ApiError(400, "配置校验失败", { modelId: "请输入模型标识" });
    },
  });
  render(<ModelSettingsPage api={api} />);
  await screen.findByRole("heading", { name: "模型服务配置" });
  await fillValidForm(user);
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByText("请输入模型标识")).toBeInTheDocument();
  expect(screen.getByText("配置校验失败")).toBeInTheDocument();
});

test("本地服务不可达时显示加载失败提示", async () => {
  const api = makeApi({
    loadConfig: () => Promise.reject(new ApiError(0, "无法连接到本地服务")),
  });
  render(<ModelSettingsPage api={api} />);
  expect(
    await screen.findByText("无法连接本地服务，请确认服务已启动后刷新重试。"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "保存" }),
  ).not.toBeInTheDocument();
});

test("服务未装配提供商时提示，不渲染表单", async () => {
  render(
    <ModelSettingsPage
      api={makeApi({ listProviders: () => Promise.resolve([]) })}
    />,
  );
  expect(await screen.findByText("未装配模型提供商插件。")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "保存" }),
  ).not.toBeInTheDocument();
});

test("装配多个提供商时提示后续版本，不渲染表单", async () => {
  render(
    <ModelSettingsPage
      api={makeApi({
        listProviders: () =>
          Promise.resolve([{ id: "openai" }, { id: "another" }]),
      })}
    />,
  );
  expect(
    await screen.findByText("已装配多个模型提供商，选择界面将在后续版本提供。"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "保存" }),
  ).not.toBeInTheDocument();
});
