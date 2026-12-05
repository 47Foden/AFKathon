import type { ReactNode } from "react";
import type { PlanResponse } from "../../schema/api";
import type { CatalogItem, ValidatedPlanItem, ValidatedRequirement } from "../../schema/types";

export function RequirementCard({ requirement, children }: {
  requirement: ValidatedRequirement;
  children?: ReactNode;
}) {
  return (
    <article className="requirement-card">
      <div className="requirement-columns">
        <div>
          <p className="requirement-type">{requirement.type}</p>
          <h3>{requirement.text}</h3>
          <p className="requirement-status">
            <span className="verdict" data-verdict={requirement.verdict}>{requirement.verdict}</span>
            <span className="badge">{requirement.badge}</span>
          </p>
          {requirement.downgraded && <p>원래 판정: {requirement.original_verdict} → 강등</p>}
        </div>
        <div>
          <h4>이력 근거</h4>
          {requirement.evidence_quote
            ? <blockquote>{requirement.evidence_quote}</blockquote>
            : <p>일치하는 원문 근거 없음</p>}
        </div>
      </div>
      {children}
    </article>
  );
}

export function PlanSuggestions({ plan, requirementText, selectedIds, onAdd, pending }: {
  plan: PlanResponse;
  requirementText: string;
  selectedIds: ReadonlySet<string>;
  onAdd: (item: ValidatedPlanItem) => void;
  pending: boolean;
}) {
  return (
    <section>
      <h4>학습 계획 제안</h4>
      <p>검증기가 제거한 항목 {plan.removed.untraceable + plan.removed.unknown_resource}개</p>
      {plan.plan_items.length === 0 ? <p>추천할 수 있는 자료가 없습니다.</p> : (
        <ul className="suggestions">
          {plan.plan_items.map((item) => (
            <li key={item.item_id}>
              <ResourceLink resource={item.resource} /> <span>{item.resource.type}</span>
              <p>근거 요건: {requirementText}</p>
              <p>완료 증빙: {item.proof_of_skill}</p>
              <p>예상 시간: {item.est_hours}시간</p>
              <p>{item.why}</p>
              <button type="button" data-testid={`btn-add-${item.item_id}`}
                disabled={pending || selectedIds.has(item.item_id)} onClick={() => onAdd(item)}>
                {selectedIds.has(item.item_id) ? "추가됨" : "이 항목 로드맵에 추가"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ResourceLink({ resource }: { resource: CatalogItem }) {
  return <a href={resource.url} target="_blank" rel="noopener">{resource.title}</a>;
}
