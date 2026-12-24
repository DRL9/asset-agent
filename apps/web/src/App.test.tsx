import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import App from "./App";

// jsdom 环境下对相对地址的 fetch 会失败，页面进入加载失败态——正好覆盖断网路径。
test("renders the model settings page", async () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { name: "模型服务配置" }),
  ).toBeInTheDocument();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("无法连接本地服务");
});
