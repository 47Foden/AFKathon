import { useState } from "react";
import sampleInput from "../../data/sample/input.json";
import type { AnalyzeRequest } from "../../schema/api";

interface InputFormProps {
  onAnalyze: (request: AnalyzeRequest) => void;
  pending?: boolean;
  prefillSample?: boolean;
}

export function InputForm({ onAnalyze, pending = false, prefillSample = false }: InputFormProps) {
  const [jds, setJds] = useState(prefillSample ? sampleInput.jds : [""]);
  const [resume, setResume] = useState(prefillSample ? sampleInput.resume : "");
  const [weeks, setWeeks] = useState(prefillSample ? String(sampleInput.weeks) : "");
  const [hours, setHours] = useState(prefillSample ? String(sampleInput.hours_per_week) : "");
  const [sample, setSample] = useState(prefillSample);

  function updateJds(next: string[]) {
    setJds(next);
    setSample(false);
  }

  function loadSample() {
    setJds(sampleInput.jds);
    setResume(sampleInput.resume);
    setWeeks(String(sampleInput.weeks));
    setHours(String(sampleInput.hours_per_week));
    setSample(true);
  }

  const valid = jds.every((jd) => jd.trim()) && resume.trim()
    && Number.isSafeInteger(Number(weeks)) && Number(weeks) >= 1
    && Number.isFinite(Number(hours)) && Number(hours) > 0;

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (!valid || pending) return;
      onAnalyze({ jds, resume, weeks: Number(weeks), hours_per_week: Number(hours), sample });
    }}>
      <fieldset className="intake-form" disabled={pending}>
        <div className="intake-toolbar">
          <button type="button" data-testid="btn-load-sample" onClick={loadSample}>
            예시 공고·이력으로 체험하기
          </button>
        </div>

        <div className="intake-grid">
          <section className="intake-panel" aria-labelledby="job-heading">
            <div className="intake-panel-heading">
              <h3 id="job-heading">채용 공고</h3>
              <span className="entry-count">{jds.length} / 3개</span>
            </div>
            <div className="intake-panel-body job-fields">
              {jds.map((jd, index) => (
                <div key={index} className="jd-field">
                  <label htmlFor={`job-${index}`}>공고 {index + 1}</label>
                  {jds.length > 1 && (
                    <button type="button" className="remove-job"
                      onClick={() => updateJds(jds.filter((_, position) => position !== index))}>
                      공고 {index + 1} 삭제
                    </button>
                  )}
                  <textarea id={`job-${index}`} value={jd} rows={5} required
                    placeholder="채용 공고의 자격 요건과 우대 사항을 붙여넣으세요."
                    onChange={(event) =>
                      updateJds(jds.map((value, position) => position === index ? event.target.value : value))
                    } />
                </div>
              ))}
              <button type="button" className="add-job" disabled={jds.length >= 3}
                onClick={() => updateJds([...jds, ""])}>공고 추가</button>
            </div>
          </section>

          <section className="intake-panel" aria-label="이력 입력">
            <div className="intake-panel-heading">
              <h3><label htmlFor="resume">내 이력</label></h3>
            </div>
            <div className="intake-panel-body resume-fields">
              <textarea id="resume" value={resume} rows={12} required
                aria-describedby="resume-privacy"
                placeholder="수강 과목, 프로젝트와 실무 경험을 입력하세요."
                onChange={(event) => {
                  setResume(event.target.value);
                  setSample(false);
                }} />
              <p id="resume-privacy">입력한 이력은 서버에 저장되지 않습니다</p>
            </div>
          </section>
        </div>

        <div className="intake-footer">
          <div className="study-settings">
            <label>
              남은 기간(주)
              <input type="number" min="1" step="1" required value={weeks} onChange={(event) => {
                setWeeks(event.target.value);
                setSample(false);
              }} />
            </label>
            <label>
              주당 학습 시간
              <input type="number" step="any" required value={hours} onChange={(event) => {
                setHours(event.target.value);
                setSample(false);
              }} />
            </label>
          </div>
          <button type="submit" data-testid="btn-analyze" disabled={!valid || pending}>갭 분석 시작</button>
        </div>
      </fieldset>
    </form>
  );
}
