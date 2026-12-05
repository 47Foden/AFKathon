// @vitest-environment jsdom
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("App smoke test", () => {
  it("renders app skeleton and shows initial input stage", () => {
    render(<App />);
    expect(screen.getByText("PathGuard")).toBeDefined();
    expect(screen.getByTestId("stage-input")).toBeDefined();
    expect(screen.getByTestId("btn-load-sample")).toBeDefined();
    expect(screen.getByTestId("btn-analyze")).toBeDefined();
  });
});
