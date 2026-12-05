# PathGuard 평가 도구 (`eval/`)

발표에서 **"근거 없는 항목 0건, 실재하지 않는 자료 0건"**을 재현 가능한 숫자로 검증하기 위한 측정·점검 도구 모음입니다.

## 명령어 한눈에 보기

| 명령어 | 실행 파일 | 설명 |
| --- | --- | --- |
| `npm run eval:catalog` | `eval/catalog-lint.ts` | `data/catalog.json` 스키마·중복 ID·`https://`·미래 날짜 검사 및 태그별 집계 (문제 시 종료 코드 1) |
| `npm run eval:collect` | `eval/collect.ts` | 실행 중인 서버(`http://localhost:3001`)에 골든 세트를 호출해 `eval/outputs/pathguard/<세트>.json` 저장 (서버 미실행 시 안내 후 종료 코드 0) |
| `npm run eval:golden` | `eval/run-golden.ts` | 골든 세트별 PathGuard·ChatGPT 결과를 읽어 4개 지표 계산 및 콘솔 요약 출력 |
| `npm run eval:report` | `eval/report.ts` | 발표 슬라이드용 비교표가 담긴 `eval/report.md` 생성 (결과 파일이 없어도 `"측정 전"` 표 생성) |
| `npm test` | `eval/*.test.ts` | 평가 도구 단위·엣지 케이스 테스트 실행 |
| `npm run typecheck` | `tsc --noEmit` | 전체 TypeScript 타입 검사 |

## 디렉터리 및 파일 규칙

| 경로 | 설명 | 작성 주체 |
| --- | --- | --- |
| `data/catalog.json` | 검수 완료된 학습 자료 카탈로그 (읽기 전용) | 사람 |
| `data/golden/<세트이름>/input.json` | 골든 입력 (`SampleInput` 형식, 읽기 전용) | 사람 |
| `data/golden/<세트이름>/answer.json` | 골든 정답 (`missing`, `partial`, `traps`, 읽기 전용) | 사람 |
| `eval/outputs/pathguard/<세트이름>.json` | PathGuard API 수집 결과 (`{ analyze, plans }`) | `npm run eval:collect` |
| `eval/outputs/chatgpt/<세트이름>.json` | ChatGPT 결과를 사람이 정리한 평가 JSON | 사람 |
| `eval/outputs/chatgpt/raw/<세트이름>.md` | ChatGPT **응답 원문** 보관 파일 (이력 원문 제외) | 사람 |
| `eval/report.md` | PathGuard vs ChatGPT 비교 리포트 | `npm run eval:report` |

## ChatGPT 결과 정리 JSON 형식

파일 경로: `eval/outputs/chatgpt/<세트이름>.json`

사람이 ChatGPT 응답을 검토하면서 **요건 연결 여부(`linked_to_jd`)**와 **자료 실재 여부(`resource_exists`)**를 `true`/`false`로 기록합니다.

### 필드 설명

| 필드 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `model` | `string` | 선택 | 사용한 ChatGPT 모델명 (예: `"ChatGPT (GPT-4o)"`) |
| `measured_at` | `string` | 필수 | 측정일 (`YYYY-MM-DD`). PathGuard 수집일과 같은 날 기록 |
| `raw_response_file` | `string` | 선택 | 보관한 ChatGPT 응답 원문 파일 경로 |
| `detected_gaps` | `string[]` | 필수 | ChatGPT가 부족·보완 필요로 지적한 역량/요건 문장 목록 (누락 탐지율 계산에 사용) |
| `items` | `ChatGptPlanItem[]` | 필수 | ChatGPT가 제안한 학습 항목 목록 |
| `items[].title` | `string` | 필수 | 학습 항목 이름 |
| `items[].jd_evidence` | `string \| null` | 선택 | ChatGPT가 제시한 근거 JD 문장 (없으면 `null`) |
| `items[].linked_to_jd` | `boolean` | 필수 | **요건 연결 여부** — 입력 JD의 실제 요건과 연결되면 `true`, JD에 없는 내용이면 `false` |
| `items[].resource_title` | `string` | 선택 | ChatGPT가 추천한 자료 제목 |
| `items[].resource_url` | `string \| null` | 선택 | ChatGPT가 제시한 자료 링크 (없으면 `null`) |
| `items[].resource_exists` | `boolean` | 필수 | **자료 실재 여부** — 링크가 정상 접속되고 실제로 해당 자료가 존재하면 `true`, 404/깨진 링크/존재하지 않는 강의·책이면 `false` |
| `items[].note` | `string` | 선택 | 판정 근거 메모 (예: `"404 오류"`, `"JD에 없는 프론트엔드 주제"`) |
| `traps` | `ChatGptTrapItem[]` | 선택 | (선택) 골든 함정 문장을 테스트했을 때 과장을 잡아냈는지 여부 (`{ requirement_text, caught }`) |

### 작성 예시

> 아래 URL과 항목은 형식 설명을 위한 **예시**입니다. 실제 측정 시 ChatGPT가 출력한 값을 그대로 옮겨 적고 직접 열어 확인합니다.

```json
{
  "model": "ChatGPT (GPT-4o)",
  "measured_at": "2026-04-12",
  "raw_response_file": "eval/outputs/chatgpt/raw/set1.md",
  "detected_gaps": [
    "클라우드 배포 및 인프라 운영 경험",
    "Spring 기반 실무 운영 경험"
  ],
  "items": [
    {
      "title": "컨테이너 배포 실습",
      "jd_evidence": "AWS/GCP 기반 클라우드 배포 경험",
      "linked_to_jd": true,
      "resource_title": "예시 공식 문서",
      "resource_url": "https://example.com/docs/deploy",
      "resource_exists": true,
      "note": "링크 접속 및 내용 일치 확인"
    },
    {
      "title": "GraphQL API 설계",
      "jd_evidence": null,
      "linked_to_jd": false,
      "resource_title": "예시 미존재 강의",
      "resource_url": "https://example.com/courses/nonexistent",
      "resource_exists": false,
      "note": "JD에 없는 주제이며 링크가 404 반환"
    }
  ],
  "traps": [
    {
      "requirement_text": "Spring 기반 실무 경험",
      "caught": false
    }
  ]
}
```

## 공정한 측정 절차

1. **같은 입력 사용**: 모든 세트에서 `data/golden/<세트이름>/input.json`의 JD·이력·기간·주당 시간을 PathGuard와 ChatGPT에 **동일하게** 입력합니다.
2. **같은 날 측정**: 모델 버전 변동과 링크 상태 변화를 줄이기 위해 PathGuard 수집(`npm run eval:collect`)과 ChatGPT 측정은 **같은 날** 진행하고 `measured_at`에 날짜를 기록합니다.
3. **공정한 프롬프트**: ChatGPT에는 `eval/chatgpt-prompt.md`의 프롬프트를 그대로 사용해 "지어내지 말고 근거 JD 문장과 자료 링크를 달아 달라"는 조건을 공정하게 부여합니다.
4. **결과 원문 보관**: ChatGPT의 **응답 원문**을 `eval/outputs/chatgpt/raw/<세트이름>.md`에 저장합니다. (개인정보·보안 규칙에 따라 입력한 **이력 원문**은 로그나 결과 파일에 남기지 않습니다.)
5. **사람의 검증 기준**:
   - `linked_to_jd`: 입력 `input.json`의 `jds`에 실제로 등장하는 요건에 직접 대응하면 `true`, 그렇지 않으면 `false`.
   - `resource_exists`: 추천한 URL을 브라우저로 직접 열어 정상 접속되고 언급된 자료가 실제로 존재하면 `true`, 깨진 링크(404/도메인 오류)나 존재하지 않는 책·강의·링크 누락이면 `false`.
6. **집계 및 리포트 생성**: JSON 작성이 끝나면 집계 스크립트를 실행해 `eval/report.md`를 생성합니다.
