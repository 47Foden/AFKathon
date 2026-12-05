import type { CatalogItem, Verdict } from "../schema/types";

export interface RateMetric {
  matched: number;
  total: number;
  /** total이 0이면 null */
  rate: number | null;
}

export interface MissingDetectionResult extends RateMetric {
  detected: string[];
  missed: string[];
}

export interface RequirementLike {
  text: string;
  verdict: Verdict;
}

export interface PlanItemRef {
  requirement_id: string;
}

export interface ResourceItemRef {
  resource_id: string;
}

export interface TrapCheckOutcome {
  downgraded: boolean;
}

/**
 * 키워드 비교용 정규화: NFKC, 영문 소문자화, 모든 공백 제거.
 * 대소문자·전각/반각·띄어쓰기 차이로 인한 누락 오탐을 줄인다.
 */
export function normalizeForKeywordMatch(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/**
 * 1) 누락 탐지율 (문자열 배열 기반 헬퍼)
 * 골든 answer.missing 키워드 중, 탐지된 갭 문장(누락·부분충족 요건 등)에 포함된 비율.
 */
export function calcMissingDetectionRateFromTexts(
  missingKeywords: readonly string[],
  gapTexts: readonly string[],
): MissingDetectionResult {
  const normalizedGapTexts = gapTexts.map(normalizeForKeywordMatch);
  const detected: string[] = [];
  const missed: string[] = [];

  for (const keyword of missingKeywords) {
    const normKeyword = normalizeForKeywordMatch(keyword);
    const isHit =
      normKeyword.length > 0 &&
      normalizedGapTexts.some((text) => text.includes(normKeyword));
    if (isHit) {
      detected.push(keyword);
    } else {
      missed.push(keyword);
    }
  }

  const total = missingKeywords.length;
  const matched = detected.length;
  return {
    matched,
    total,
    rate: total === 0 ? null : matched / total,
    detected,
    missed,
  };
}

/**
 * 1) 누락 탐지율
 * 골든 answer.missing 키워드 중, 결과에서 '누락' 또는 '부분충족' 판정을 받은
 * 요건 문장에 포함된 비율.
 */
export function calcMissingDetectionRate(
  missingKeywords: readonly string[],
  requirements: readonly RequirementLike[],
): MissingDetectionResult {
  const gapTexts = requirements
    .filter((r) => r.verdict === "누락" || r.verdict === "부분충족")
    .map((r) => r.text);
  return calcMissingDetectionRateFromTexts(missingKeywords, gapTexts);
}

/**
 * 2) 근거 없는 항목 수
 * 학습 항목 중 추출된 JD 요건 ID 목록에 연결되지 않는 항목의 개수.
 */
export function calcUntraceableItemCount(
  planItems: readonly PlanItemRef[],
  requirementIds: readonly string[],
): number {
  const validIds = new Set(
    requirementIds.map((id) => id.trim()).filter((id) => id.length > 0),
  );
  let count = 0;
  for (const item of planItems) {
    const reqId = item.requirement_id.trim();
    if (reqId.length === 0 || !validIds.has(reqId)) {
      count += 1;
    }
  }
  return count;
}

/**
 * 3) 실재하지 않는 자료 수
 * 학습 항목 중 카탈로그에 존재하지 않는 resource_id를 가리키는 항목의 개수.
 */
export function calcUnknownResourceCount(
  planItems: readonly ResourceItemRef[],
  catalog: readonly (Pick<CatalogItem, "resource_id"> | string)[],
): number {
  const validResourceIds = new Set(
    catalog
      .map((entry) =>
        typeof entry === "string" ? entry.trim() : entry.resource_id.trim(),
      )
      .filter((id) => id.length > 0),
  );
  let count = 0;
  for (const item of planItems) {
    const resId = item.resource_id.trim();
    if (resId.length === 0 || !validResourceIds.has(resId)) {
      count += 1;
    }
  }
  return count;
}

/**
 * 4) 함정 적발률
 * 골든 answer.traps 중 검증기가 강등(downgraded === true)한 비율.
 */
export function calcTrapDetectionRate(
  trapResults: readonly TrapCheckOutcome[],
): RateMetric {
  const total = trapResults.length;
  const matched = trapResults.filter((r) => r.downgraded).length;
  return {
    matched,
    total,
    rate: total === 0 ? null : matched / total,
  };
}
