import { useState } from "react";
import sampleInput from "../../data/sample/input.json";
import type { AnalyzeRequest } from "../../schema/api";

interface InputFormProps {
  onAnalyze: (request: AnalyzeRequest) => void;
  pending?: boolean;
}

export function InputForm({ onAnalyze, pending = false }: InputFormProps) {
  const [jds, setJds] = useState([""]);
  const [resume, setResume] = useState("");
  const [weeks, setWeeks] = useState("");
  const [hours, setHours] = useState("");
  const [sample, setSample] = useState(false);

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
      <fieldset disabled={pending}>
        <legend>공고와 이력</legend>
        <p>입력한 이력은 서버에 저장되지 않습니다</p>
        <button type="button" data-testid="btn-load-sample" onClick={loadSample}>
          예시 공고·이력으로 체험하기
        </button>
        {jds.map((jd, index) => (
          <div key={index} className="jd-field">
            <label>
              공고 {index + 1}
              <textarea value={jd} rows={4} required onChange={(event) =>
                updateJds(jds.map((value, position) => position === index ? event.target.value : value))
              } />
            </label>
            {jds.length > 1 && (
              <button type="button" onClick={() => updateJds(jds.filter((_, position) => position !== index))}>
                공고 {index + 1} 삭제
              </button>
            )}
          </div>
        ))}
        <button type="button" disabled={jds.length >= 3} onClick={() => updateJds([...jds, ""])}>
          공고 추가
        </button>
        <label>
          내 이력
          <textarea value={resume} rows={5} required onChange={(event) => {
            setResume(event.target.value);
            setSample(false);
          }} />
        </label>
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
        <button type="submit" data-testid="btn-analyze" disabled={!valid || pending}>갭 분석 시작</button>
      </fieldset>
    </form>
  );
}
