import type { SampleInput, AnalyzeResponse, PlanResponse, RoadmapResponse } from "../../../schema/api";

export const sampleInput: SampleInput = {
  jds: [
    `[백엔드 엔지니어 채용]
- 필수 역량:
  * Java 및 Spring Boot 기반 백엔드 API 시스템 개발 경험
  * RDBMS(MySQL, PostgreSQL) 테이블 모델링 및 SQL 쿼리 최적화 경험
  * RESTful API 설계 및 개발 역량
- 우대 역량:
  * Docker 및 AWS 클라우드 인프라 기반 배포 및 운영 경험
  * Redis 캐시 및 대용량 트래픽 분산 시스템 경험`
  ],
  resume: `[이력 사항]
- 컴퓨터공학 전공 (학사 졸업)
- 프로젝트: 도서 대여 관리 웹 서비스 개발 (3인 팀 프로젝트)
  * Java 17, Spring Boot를 활용하여 회원 및 대여 관리 REST API 개발
  * MySQL 데이터베이스 연동 및 기본 CRUD 엔티티 설계
  * Git을 이용한 소스 코드 형상 관리`,
  weeks: 12,
  hours_per_week: 10,
};

export const mockAnalyze: AnalyzeResponse = {
  source: "cache",
  requirements: [
    {
      requirement_id: "R1",
      text: "Java 및 Spring Boot 기반 백엔드 API 시스템 개발 경험",
      type: "필수",
      verdict: "부분충족",
      evidence_quote: "Spring Boot를 활용하여 회원 및 대여 관리 REST API 개발",
      badge: "원문 근거 일치",
      original_verdict: "부분충족",
      downgraded: false,
    },
    {
      requirement_id: "R2",
      text: "RDBMS(MySQL, PostgreSQL) 테이블 모델링 및 SQL 쿼리 최적화 경험",
      type: "필수",
      verdict: "부분충족",
      evidence_quote: "MySQL 데이터베이스 연동 및 기본 CRUD 엔티티 설계",
      badge: "원문 근거 일치",
      original_verdict: "부분충족",
      downgraded: false,
    },
    {
      requirement_id: "R3",
      text: "RESTful API 설계 및 개발 역량",
      type: "필수",
      verdict: "충족",
      evidence_quote: "회원 및 대여 관리 REST API 개발",
      badge: "원문 근거 일치",
      original_verdict: "충족",
      downgraded: false,
    },
    {
      requirement_id: "R4",
      text: "Docker 및 AWS 클라우드 인프라 기반 배포 및 운영 경험",
      type: "우대",
      verdict: "누락",
      evidence_quote: null,
      badge: "보완 필요",
      original_verdict: "누락",
      downgraded: false,
    },
    {
      requirement_id: "R5",
      text: "Redis 캐시 및 대용량 트래픽 분산 시스템 경험",
      type: "우대",
      verdict: "누락",
      evidence_quote: null,
      badge: "보완 필요",
      original_verdict: "누락",
      downgraded: false,
    },
  ],
};

export const mockPlans: Record<string, PlanResponse> = {
  R1: {
    source: "cache",
    removed: { untraceable: 0, unknown_resource: 0 },
    plan_items: [
      {
        item_id: "R1-1",
        requirement_id: "R1",
        resource_id: "C01",
        proof_of_skill: "Spring Boot 계층형 아키텍처와 통합 테스트가 포함된 실전 결제 API 구축",
        est_hours: 15,
        why: "학부 프로젝트 수준의 CRUD를 넘어 예외 처리, 트랜잭션 격리, 테스트 코드를 포함한 실무 역량을 입증합니다.",
        resource: {
          resource_id: "C01",
          title: "스프링 부트와 JPA 실전 웹 애플리케이션 개발",
          type: "강의",
          url: "https://www.inflearn.com/course/spring-boot-jpa-app",
          tags: ["Spring", "JPA", "Backend"],
          est_hours: 15,
          checked_at: "2026-03-01",
        },
      },
    ],
  },
  R2: {
    source: "cache",
    removed: { untraceable: 0, unknown_resource: 0 },
    plan_items: [
      {
        item_id: "R2-1",
        requirement_id: "R2",
        resource_id: "C02",
        proof_of_skill: "인덱스 최적화 및 쿼리 실행 계획(EXPLAIN) 튜닝 보고서",
        est_hours: 12,
        why: "복합 인덱스 설계와 슬로우 쿼리 개선 경험으로 데이터베이스 최적화 역량을 증명합니다.",
        resource: {
          resource_id: "C02",
          title: "Real MySQL 8.0 1권: 아키텍처와 쿼리 튜닝",
          type: "책",
          url: "https://wikibook.co.kr/real-mysql-80-1/",
          tags: ["MySQL", "RDBMS", "인덱스"],
          est_hours: 12,
          checked_at: "2026-03-01",
        },
      },
    ],
  },
  R4: {
    source: "cache",
    removed: { untraceable: 0, unknown_resource: 0 },
    plan_items: [
      {
        item_id: "R4-1",
        requirement_id: "R4",
        resource_id: "C03",
        proof_of_skill: "Dockerfile 작성 및 GitHub Actions를 활용한 AWS ECS 무중단 배포 파이프라인",
        est_hours: 16,
        why: "컨테이너 기반 CI/CD 자동화를 직접 구성하여 클라우드 배포 역량을 증빙합니다.",
        resource: {
          resource_id: "C03",
          title: "Docker 및 AWS 배포 실전 가이드",
          type: "강의",
          url: "https://example.com/docker-aws-deployment",
          tags: ["Docker", "AWS", "CI/CD"],
          est_hours: 16,
          checked_at: "2026-03-01",
        },
      },
    ],
  },
  R5: {
    source: "cache",
    removed: { untraceable: 0, unknown_resource: 0 },
    plan_items: [
      {
        item_id: "R5-1",
        requirement_id: "R5",
        resource_id: "C04",
        proof_of_skill: "Redis 기반 조회수 캐싱 및 Look-aside 패턴 적용 벤치마크",
        est_hours: 10,
        why: "데이터베이스 부하 분산 및 캐시 무효화 전략을 구현하여 분산 환경 이해도를 나타냅니다.",
        resource: {
          resource_id: "C04",
          title: "개발자를 위한 레디스 핵심 가이드",
          type: "책",
          url: "https://example.com/redis-guide",
          tags: ["Redis", "캐싱", "대용량트래픽"],
          est_hours: 10,
          checked_at: "2026-03-01",
        },
      },
    ],
  },
};

export const mockRoadmap: RoadmapResponse = {
  weeks: 12,
  hours_per_week: 10,
  scheduled: [
    {
      ...mockPlans.R1.plan_items[0],
      requirement_text: "Java 및 Spring Boot 기반 백엔드 API 시스템 개발 경험",
      requirement_type: "필수",
      score: 3, // 필수(3) * 부분충족(1)
      start_week: 1,
      end_week: 2,
    },
    {
      ...mockPlans.R2.plan_items[0],
      requirement_text: "RDBMS(MySQL, PostgreSQL) 테이블 모델링 및 SQL 쿼리 최적화 경험",
      requirement_type: "필수",
      score: 3, // 필수(3) * 부분충족(1)
      start_week: 3,
      end_week: 4,
    },
    {
      ...mockPlans.R4.plan_items[0],
      requirement_text: "Docker 및 AWS 클라우드 인프라 기반 배포 및 운영 경험",
      requirement_type: "우대",
      score: 2, // 우대(1) * 누락(2)
      start_week: 5,
      end_week: 6,
    },
    {
      ...mockPlans.R5.plan_items[0],
      requirement_text: "Redis 캐시 및 대용량 트래픽 분산 시스템 경험",
      requirement_type: "우대",
      score: 2, // 우대(1) * 누락(2)
      start_week: 7,
      end_week: 7,
    },
  ],
  over_deadline: [],
  checklist: [
    {
      item_id: "R1-1",
      text: "Spring Boot 계층형 아키텍처와 통합 테스트가 포함된 실전 결제 API 구축",
      requirement_text: "Java 및 Spring Boot 기반 백엔드 API 시스템 개발 경험",
    },
    {
      item_id: "R2-1",
      text: "인덱스 최적화 및 쿼리 실행 계획(EXPLAIN) 튜닝 보고서",
      requirement_text: "RDBMS(MySQL, PostgreSQL) 테이블 모델링 및 SQL 쿼리 최적화 경험",
    },
    {
      item_id: "R4-1",
      text: "Dockerfile 작성 및 GitHub Actions를 활용한 AWS ECS 무중단 배포 파이프라인",
      requirement_text: "Docker 및 AWS 클라우드 인프라 기반 배포 및 운영 경험",
    },
    {
      item_id: "R5-1",
      text: "Redis 기반 조회수 캐싱 및 Look-aside 패턴 적용 벤치마크",
      requirement_text: "Redis 캐시 및 대용량 트래픽 분산 시스템 경험",
    },
  ],
  removed_total: 0,
};
