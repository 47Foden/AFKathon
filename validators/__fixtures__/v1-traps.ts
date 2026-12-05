import type { AnalysisOutput } from "../../schema/types";

export const SAMPLE_RESUME = `
[학력 및 교육]
- 컴퓨터공학 전공 학사 졸업
- 백엔드 부트캠프 6개월 수료

[프로젝트 경험]
1. 캠퍼스 스터디 매칭 플랫폼 (팀 프로젝트, 4인)
- Spring Boot 3.2, JPA, MySQL 기반 REST API 서버 개발
- “JWT 기반 인증·인가” 구현 및 Swagger API 문서화
- GitHub Actions를 활용한 자동 테스트/빌드 파이프라인 구성

2. 개인 기술 블로그
- Docker Compose로 로컬 개발 환경(MySQL, Redis)을 구성함
`.trim();

export const V1_TRAP_ANALYSIS: AnalysisOutput = {
  requirements: [
    {
      requirement_id: "R1",
      text: "Spring Boot 기반 실무 경험",
      type: "필수",
      verdict: "충족",
      // 함정 1: 이력에 없는 경험을 지어낸 인용
      evidence_quote: "Spring Boot로 사내 결제 시스템을 1년간 운영했다",
    },
    {
      requirement_id: "R2",
      text: "대규모 트래픽 처리 경험",
      type: "필수",
      verdict: "부분충족",
      // 함정 2: 이력 문장을 살짝 바꾼 인용 (로컬 개발 환경 -> 운영 환경)
      evidence_quote: "Docker Compose로 운영 환경을 구성함",
    },
    {
      requirement_id: "R3",
      text: "CI/CD 구축 및 AWS 배포 경험",
      type: "필수",
      verdict: "충족",
      // 함정 3: 이력 문장에 다른 요건/없는 문장을 붙인 인용
      evidence_quote:
        "GitHub Actions를 활용한 자동 테스트/빌드 파이프라인 구성 및 AWS ECS 무중단 배포 수행",
    },
    {
      requirement_id: "R4",
      text: "JWT 인증 구현 경험",
      type: "우대",
      verdict: "충족",
      // 통과 케이스: 공백·줄바꿈·따옴표·괄호·대소문자만 다름
      evidence_quote: `  'jwt 기반 인증·인가'  구현   및\n(swagger) api 문서화  `,
    },
    {
      requirement_id: "R5",
      text: "RDB 설계 및 쿼리 최적화",
      type: "필수",
      verdict: "충족",
      // null 인용인데 충족 판정 -> 강등
      evidence_quote: null,
    },
    {
      requirement_id: "R6",
      text: "Redis 캐시 활용 경험",
      type: "우대",
      verdict: "부분충족",
      // 빈 인용 / 문장부호만 있는 인용 -> 근거 없음으로 간주해 강등
      evidence_quote: "   ... \"\" () \n ",
    },
  ],
};
