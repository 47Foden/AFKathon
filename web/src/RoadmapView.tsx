import type { RoadmapResponse } from "../../schema/api";
import type { RoadmapItem } from "../../schema/types";
import { ResourceLink } from "./AnalysisView";

function RoadmapEntry({ item }: { item: RoadmapItem }) {
  return (
    <>
      <p className="week-range">
        {item.start_week === item.end_week
          ? `${item.start_week}주차`
          : `${item.start_week}주차 ~ ${item.end_week}주차`}
      </p>
      <h4><ResourceLink resource={item.resource} /></h4>
      <p>근거 요건: {item.requirement_text}</p>
      <p>예상 시간: {item.est_hours}시간</p>
    </>
  );
}

export function RoadmapView({ roadmap }: { roadmap: RoadmapResponse }) {
  return (
    <>
      <p>{roadmap.weeks}주 · 주당 {roadmap.hours_per_week}시간</p>
      <p>검증기가 제거한 항목 {roadmap.removed_total}개</p>
      <section aria-labelledby="timeline-heading">
        <h3 id="timeline-heading">주차별 타임라인</h3>
        {roadmap.scheduled.length ? (
          <ol className="timeline">
            {roadmap.scheduled.map((item) => (
              <li key={item.item_id}><RoadmapEntry item={item} /></li>
            ))}
          </ol>
        ) : <p>기간 안에 배치된 항목이 없습니다.</p>}
      </section>
      <section aria-labelledby="deadline-heading">
        <h3 id="deadline-heading">기간 초과</h3>
        {roadmap.over_deadline.length ? (
          <ul className="suggestions">
            {roadmap.over_deadline.map((item) => (
              <li key={item.item_id}><RoadmapEntry item={item} /></li>
            ))}
          </ul>
        ) : <p>기간을 초과한 항목이 없습니다.</p>}
      </section>
      <section aria-labelledby="checklist-heading">
        <h3 id="checklist-heading">포트폴리오 체크리스트</h3>
        {roadmap.checklist.length ? (
          <ul className="checklist">
            {roadmap.checklist.map((item) => (
              <li key={item.item_id}>
                <label><input type="checkbox" /> {item.text}</label>
                <p>근거 요건: {item.requirement_text}</p>
              </li>
            ))}
          </ul>
        ) : <p>기간 안에 완료할 증빙이 없습니다.</p>}
      </section>
    </>
  );
}
