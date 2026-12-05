// @vitest-environment jsdom
import userEvent from "@testing-library/user-event";
import sampleInput from "../../data/sample/input.json";
import React from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";
import { InputForm } from "./InputForm";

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

it("requires complete input and sends the sample flag only for the unedited example", async () => {
  const user = userEvent.setup();
  const onAnalyze = vi.fn();
  render(<InputForm onAnalyze={onAnalyze} />);

  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "갭 분석 시작" });
  expect(submit.disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "공고 추가" }));
  await user.click(screen.getByRole("button", { name: "공고 추가" }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "공고 추가" }).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "공고 3 삭제" }));
  expect(screen.queryByLabelText("공고 3")).toBeNull();

  await user.click(screen.getByTestId("btn-load-sample"));
  await user.click(submit);
  expect(onAnalyze).toHaveBeenLastCalledWith({ ...sampleInput, sample: true });

  await user.type(screen.getByLabelText("내 이력"), "편집");
  await user.click(submit);
  expect(onAnalyze).toHaveBeenLastCalledWith(expect.objectContaining({ sample: false }));
});
