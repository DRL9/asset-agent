import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";

import { useTheme } from "./useTheme.ts";

function Probe() {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" onClick={toggle}>
      {theme}
    </button>
  );
}

test("切换主题更新 data-theme 并记忆选择", async () => {
  localStorage.removeItem("aa.theme");
  document.documentElement.setAttribute("data-theme", "light");
  const user = userEvent.setup();
  render(<Probe />);
  expect(screen.getByRole("button", { name: "light" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "light" }));
  expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  expect(localStorage.getItem("aa.theme")).toBe("dark");
  expect(screen.getByRole("button", { name: "dark" })).toBeInTheDocument();
  localStorage.removeItem("aa.theme");
});

test("再次切换回到浅色", async () => {
  localStorage.removeItem("aa.theme");
  document.documentElement.setAttribute("data-theme", "dark");
  const user = userEvent.setup();
  render(<Probe />);
  await user.click(screen.getByRole("button", { name: "dark" }));
  expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  expect(localStorage.getItem("aa.theme")).toBe("light");
  localStorage.removeItem("aa.theme");
});
