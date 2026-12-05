// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import sampleAnalysis from "../../data/sample/analyze.json";
import sampleInput from "../../data/sample/input.json";
import samplePlans from "../../data/sample/plan.json";
import { App } from "./App";
import { setApiModeForTest } from "./api";

afterEach(() => {
  cleanup();
  setApiModeForTest(null);
  vi.unstubAllGlobals();
});

async function startExample() {
  const user = userEvent.setup();
  const view = render(<App />);
  await user.click(screen.getByTestId("btn-load-sample"));
  await user.click(screen.getByTestId("btn-analyze"));
  await screen.findByTestId("stage-analysis");
  return { ...view, user };
}

function expectUniqueTestIds(container: HTMLElement) {
  const ids = [...container.querySelectorAll("[data-testid]")]
    .map((element) => element.getAttribute("data-testid"));
  expect(new Set(ids).size).toBe(ids.length);
}

describe("PathGuard example flow", () => {
  it("starts the grading flow from prefilled inputs without loading the sample manually", async () => {
    setApiModeForTest("mock");
    const user = userEvent.setup();
    render(<App />);

    for (const [index, jd] of sampleInput.jds.entries()) {
      expect(screen.getByRole("textbox", { name: `공고 ${index + 1}` })).toHaveValue(jd);
    }
    expect(screen.getByRole("textbox", { name: "내 이력" })).toHaveValue(sampleInput.resume);
    expect(screen.getByRole("spinbutton", { name: "남은 기간(주)" })).toHaveValue(sampleInput.weeks);
    expect(screen.getByRole("spinbutton", { name: "주당 학습 시간" })).toHaveValue(sampleInput.hours_per_week);

    const analyzeButton = screen.getByTestId("btn-analyze");
    expect(analyzeButton).toBeEnabled();
    await user.click(analyzeButton);
    await user.click((await screen.findAllByTestId(/^btn-plan-/))[0]);
    await user.click((await screen.findAllByTestId(/^btn-add-/))[0]);
    await user.click(screen.getByTestId("btn-roadmap"));

    const timeline = await screen.findByRole("region", { name: "주차별 타임라인" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(1);
  });

  it.each(["mock", "real"] as const)("reaches the timeline via all five buttons in %s mode", async (mode) => {
    setApiModeForTest(mode);
    const fetchStub = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchStub);
    const { container, user } = await startExample();

    const viewRoadmap = screen.getByTestId("btn-roadmap");
    expect(viewRoadmap).toBeDisabled();
    expectUniqueTestIds(container);

    const firstPlan = screen.getAllByTestId(/^btn-plan-/)[0];
    await user.click(firstPlan);
    const addItem = await screen.findAllByTestId(/^btn-add-/).then(([button]) => button);
    const item = samplePlans.R2.plan_items[0];
    expect(addItem).toHaveAttribute("data-testid", `btn-add-${item.item_id}`);
    expect(screen.getByRole("link", { name: item.resource.title })).toHaveAttribute("href", item.resource.url);

    await user.click(addItem);
    expect(addItem).toBeDisabled();
    expect(addItem).toHaveTextContent("추가됨");

    for (const id of ["R4", "R8"]) await user.click(screen.getByTestId(`btn-plan-${id}`));
    expect(screen.getByText("선택한 항목 1개 · 검증기가 제거한 항목 2개")).toBeInTheDocument();
    expectUniqueTestIds(container);

    await user.click(viewRoadmap);
    await screen.findByTestId("stage-roadmap");
    const timeline = screen.getByRole("region", { name: "주차별 타임라인" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(1);
    expect(within(timeline).getByText(/1주차/)).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: item.resource.title })).toBeInTheDocument();
    expect(screen.getByText("검증기가 제거한 항목 2개")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: item.proof_of_skill })).toBeInTheDocument();
    expectUniqueTestIds(container);

    if (mode === "mock") {
      expect(fetchStub).not.toHaveBeenCalled();
    } else {
      for (const path of ["/api/analyze", "/api/plan"]) {
        const calls = fetchStub.mock.calls.filter(([url]) => url === path);
        expect(calls.length).toBeGreaterThan(0);
        for (const [, options] of calls) expect(JSON.parse(options.body).sample).toBe(true);
      }
      expect(fetchStub).toHaveBeenLastCalledWith("/api/roadmap", expect.any(Object));
    }
  });

  it("disables input during a real request and retries after an API error", async () => {
    setApiModeForTest("real");
    let finish: ((response: Response) => void) | undefined;
    const fetchStub = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(new Response(JSON.stringify(sampleAnalysis)));
    vi.stubGlobal("fetch", fetchStub);

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId("btn-load-sample"));
    await user.type(screen.getByLabelText("내 이력"), "편집");
    await user.click(screen.getByTestId("btn-analyze"));

    expect(screen.getByRole("status")).toHaveTextContent("갭을 분석하고 있습니다.");
    expect(screen.getByTestId("btn-analyze")).toBeDisabled();
    expect(screen.getByTestId("btn-load-sample")).toBeDisabled();
    expect(JSON.parse(fetchStub.mock.calls[0][1].body)).toMatchObject({
      sample: false,
      resume: sampleInput.resume + "편집",
    });

    finish?.(new Response(JSON.stringify({
      error: { code: "LLM_TIMEOUT", message: "분석 시간이 초과되었습니다." },
    }), { status: 504 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("분석 시간이 초과되었습니다.");
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByTestId("stage-analysis")).toBeInTheDocument();
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });
});

it("renders the fixed button labels, verdicts and badges verbatim", async () => {
  setApiModeForTest("mock");
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByTestId("btn-load-sample").textContent?.trim()).toBe("예시 공고·이력으로 체험하기");
  expect(screen.getByTestId("btn-analyze").textContent?.trim()).toBe("갭 분석 시작");
  await user.click(screen.getByTestId("btn-load-sample"));
  await user.click(screen.getByTestId("btn-analyze"));
  await screen.findByTestId("stage-analysis");

  expect(screen.queryByTestId("btn-plan-R1")).not.toBeInTheDocument();
  expect(screen.getByTestId("btn-plan-R2").textContent?.trim()).toBe("학습 계획 받기");
  expect(screen.getByTestId("btn-roadmap").textContent?.trim()).toBe("최종 로드맵 확인");
  for (const verdict of ["충족", "부분충족", "누락"]) {
    expect(screen.getAllByText(verdict, { exact: true }).length).toBeGreaterThan(0);
  }
  for (const badge of ["원문 근거 일치", "보완 필요"]) {
    expect(screen.getAllByText(badge, { exact: true }).length).toBeGreaterThan(0);
  }
  expect(screen.getByText("원래 판정: 충족 → 강등")).toBeInTheDocument();
  await user.click(screen.getByTestId("btn-plan-R2"));
  const addButton = await screen.findByTestId(`btn-add-${samplePlans.R2.plan_items[0].item_id}`);
  expect(addButton.textContent?.trim()).toBe("이 항목 로드맵에 추가");
});
