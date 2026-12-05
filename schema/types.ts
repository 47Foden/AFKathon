// PathGuard 공용 타입 — 0단계 고정. 변경하려면 4인 합의 후 실행 전에만 바꾼다.

export type ReqType = "필수" | "우대";
export type Verdict = "충족" | "부분충족" | "누락";
export type Badge = "원문 근거 일치" | "보완 필요";
export type ResourceType = "강의" | "책" | "공식 문서" | "실습";

/** LLM이 내는 요건 판정 (검증 전) */
export interface Requirement {
  requirement_id: string; // "R1", "R2" ...
  text: string; // JD 원문 문장
  type: ReqType;
  verdict: Verdict;
  evidence_quote: string | null; // 내 이력 원문 인용. 누락이면 null
}

/** LLM이 내는 학습 항목 (검증 전) */
export interface PlanItem {
  item_id: string; // 서버가 "{requirement_id}-{n}" 형태로 다시 매긴다 (예: "R2-1")
  requirement_id: string;
  resource_id: string; // 카탈로그 ID (예: "C07")
  proof_of_skill: string; // 완료 증빙 결과물
  est_hours: number;
  why: string; // 한두 문장 설명
}

export interface AnalysisOutput {
  requirements: Requirement[];
}

export interface PlanOutput {
  plan_items: PlanItem[];
}

/** data/catalog.json 의 한 항목 (사람이 작성·링크 확인) */
export interface CatalogItem {
  resource_id: string;
  title: string;
  type: ResourceType;
  url: string;
  tags: string[]; // 다루는 역량
  est_hours: number;
  checked_at: string; // 링크 확인일 YYYY-MM-DD
}

/** V1 검증을 거친 요건 */
export interface ValidatedRequirement extends Requirement {
  badge: Badge;
  original_verdict: Verdict; // 강등 전 판정
  downgraded: boolean;
}

export interface ValidatedAnalysis {
  requirements: ValidatedRequirement[];
}

/** V2·V3 검증을 거친 학습 항목. 자료 제목·URL은 resource 에서만 출력한다 */
export interface ValidatedPlanItem extends PlanItem {
  resource: CatalogItem;
}

export interface RemovedCounts {
  untraceable: number; // V2: JD 요건에 연결되지 않아 제거
  unknown_resource: number; // V3: 카탈로그에 없어 제거
}

export interface ValidatedPlan {
  plan_items: ValidatedPlanItem[];
  removed: RemovedCounts;
}

export interface RoadmapInput {
  requirements: ValidatedRequirement[];
  items: ValidatedPlanItem[]; // 사용자가 로드맵에 추가한 항목
  weeks: number; // 남은 기간
  hours_per_week: number;
  removed_total: number; // 이번 세션에서 검증기가 제거한 항목 수 합계
}

export interface RoadmapItem extends ValidatedPlanItem {
  requirement_text: string;
  requirement_type: ReqType;
  score: number; // 유형 가중치(필수 3, 우대 1) × 판정 가중치(누락 2, 부분충족 1)
  start_week: number; // 1부터
  end_week: number;
}

export interface ChecklistEntry {
  item_id: string;
  text: string; // 완료 증빙 결과물
  requirement_text: string; // 근거 JD 요건
}

export interface Roadmap {
  weeks: number;
  hours_per_week: number;
  scheduled: RoadmapItem[]; // 기간 안에 들어간 항목
  over_deadline: RoadmapItem[]; // 기간 초과 항목
  checklist: ChecklistEntry[]; // 포트폴리오 체크리스트
  removed_total: number;
}
