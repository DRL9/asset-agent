import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import App from "./App";

test("renders the Asset Agent welcome page", () => {
  render(<App />);

  expect(
    screen.getByRole("heading", { name: "Asset Agent" }),
  ).toBeInTheDocument();
  expect(screen.getByText("资产研究助手")).toBeInTheDocument();
});
