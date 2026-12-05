import type { ReqType, Verdict } from "../schema/types";

export interface ScoredEntry {
  score: number;
  requirement_id: string;
  item_id: string;
}

/**
 * 우선순위 점수 계산:
 * 점수 = 유형 가중치(필수 3, 우대 1) × 판정 가중치(누락 2, 부분충족 1)
 * 판정이 '충족'인 요건의 항목은 점수 0으로 맨 뒤에 둔다.
 */
export function computePriorityScore(type: ReqType, verdict: Verdict): number {
  if (verdict === "충족") {
    return 0;
  }
  const typeWeight = type === "필수" ? 3 : 1;
  const verdictWeight = verdict === "누락" ? 2 : 1;
  return typeWeight * verdictWeight;
}

/** 로캘에 의존하지 않는 결정론적 코드포인트 문자열 비교 */
export function compareCodePoint(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * requirement_id 오름차순 비교 (숫자 기준, 예: R2 < R10).
 * 문자열 내 숫자 토큰은 정수 값으로 비교하고, 그 외 토큰은 코드포인트로 비교한다.
 */
export function compareRequirementId(a: string, b: string): number {
  const tokensA = a.match(/\d+|\D+/g) ?? [];
  const tokensB = b.match(/\d+|\D+/g) ?? [];
  const len = Math.min(tokensA.length, tokensB.length);

  for (let i = 0; i < len; i += 1) {
    const ta = tokensA[i];
    const tb = tokensB[i];
    const isNumA = /^\d+$/.test(ta);
    const isNumB = /^\d+$/.test(tb);

    if (isNumA && isNumB) {
      const diff = Number(ta) - Number(tb);
      if (diff !== 0) return diff;
    } else {
      const cmp = compareCodePoint(ta, tb);
      if (cmp !== 0) return cmp;
    }
  }

  if (tokensA.length !== tokensB.length) {
    return tokensA.length - tokensB.length;
  }
  return compareCodePoint(a, b);
}

/**
 * 정렬 비교: 점수 내림차순 → requirement_id 오름차순(숫자 기준) → item_id 오름차순
 */
export function compareRoadmapOrder(a: ScoredEntry, b: ScoredEntry): number {
  if (a.score !== b.score) {
    return b.score - a.score;
  }
  const reqCmp = compareRequirementId(a.requirement_id, b.requirement_id);
  if (reqCmp !== 0) {
    return reqCmp;
  }
  return compareCodePoint(a.item_id, b.item_id);
}
