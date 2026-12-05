import type { ReactNode } from "react";
import type { ValidatedRequirement } from "../../schema/types";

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
