// @vitest-environment jsdom
import userEvent from "@testing-library/user-event";
import sampleInput from "../../data/sample/input.json";
import React from "react";
import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";

afterEach(cleanup);

describe("App smoke test", () => {
  it("renders app skeleton and shows initial input stage", () => {
    render(<App />);
    expect(screen.getByText("PathGuard")).toBeDefined();
    expect(screen.getByTestId("stage-input")).toBeDefined();
    expect(screen.getByTestId("btn-load-sample")).toBeDefined();
    expect(screen.getByTestId("btn-analyze")).toBeDefined();
  });
});

it("loads all four sample fields", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByTestId("btn-load-sample"));
  sampleInput.jds.forEach((jd, index) => {
    expect(screen.getByLabelText<HTMLTextAreaElement>(`공고 ${index + 1}`).value).toBe(jd);
  });
  expect(screen.getByLabelText<HTMLTextAreaElement>("내 이력").value).toBe(sampleInput.resume);
  expect(screen.getByDisplayValue(String(sampleInput.weeks))).toBeDefined();
  expect(screen.getByDisplayValue(String(sampleInput.hours_per_week))).toBeDefined();
});
