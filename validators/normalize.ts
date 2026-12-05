/**
 * V1 원문 인용 일치 검증을 위한 텍스트 정규화.
 * - 유니코드 NFKC 정규화 (전각/반각 등 호환 문자 통일)
 * - 모든 공백 및 줄바꿈 제거
 * - 문장부호·따옴표·괄호(\p{P} 및 백틱) 제거
 * - 영문 소문자화
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\s\p{P}`]/gu, "")
    .toLowerCase();
}
