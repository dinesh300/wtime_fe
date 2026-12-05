import { useEffect, useState } from "react";
import { getSummary, postGroundTruth } from "../api/vision.js";

const GT_PLACEHOLDER = "samples:\n  - {t: 30, queue_people: 4, queue_parties: 3}\n  - {t: 60, queue_people: 5, queue_parties: 3}";

// The summary of the run that just ended (null while a run is in progress or before any run).
// `vision` is the useVisionJob() result.
export function useRunSummary(vision) {
  const { job, jobId } = vision;
  const status = job?.status;
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  // A running (or new) job has no summary yet; fetch it once the job ends.
  useEffect(() => {
    if (!jobId || !job || status === "running") {
      setSummary(null);
      setError(null);
      return;
    }
    let active = true;
    getSummary(jobId)
      .then((sm) => active && setSummary(sm))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [jobId, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkAccuracy = async (yamlText) => {
    setError(null);
    try {
      await postGroundTruth(jobId, yamlText);
      setSummary(await getSummary(jobId));
    } catch (e) {
      setError(e.message);
    }
  };

  return { summary, error, checkAccuracy, config: job ? { file: job.config_file, calibration: job.calibration_file, evalCycle: job.eval_cycle_seconds } : null };
}

function StepChart({ points }) {
  if (points.length < 2) return null;
  const W = 600, H = 120, P = 10;
  const maxT = Math.max(...points.map((p) => p.t)) || 1;
  const maxY = Math.max(1, ...points.map((p) => p.queue_people));
  const x = (t) => P + ((W - 2 * P) * t) / maxT;
  const y = (v) => H - P - ((H - 2 * P) * v) / maxY;
  const steps = (key) => {
    let d = `M ${x(points[0].t)} ${y(points[0][key])}`;
    for (let i = 1; i < points.length; i++) d += ` H ${x(points[i].t)} V ${y(points[i][key])}`;
    return d;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="People and customers in the queue over time">
      <path d={steps("queue_people")} fill="none" stroke="var(--brand)" strokeWidth="2" />
      <path d={steps("queue_parties")} fill="none" stroke="#f58230" strokeWidth="2" strokeDasharray="5 4" />
      <text x={P} y={12} fontSize="11" fill="var(--muted)">max {maxY} · people solid, customers dashed</text>
      <text x={W - P} y={H - 2} fontSize="11" fill="var(--muted)" textAnchor="end">{maxT.toFixed(0)} s</text>
    </svg>
  );
}

// What a finished run found: count over time, stats and an optional accuracy check against a human count.
// `run` is the useRunSummary() result.
export default function RunSummaryPanel({ run }) {
  const { summary, error, checkAccuracy, config } = run;
  const [gtText, setGtText] = useState("");

  if (!summary) return error ? <p className="error">{error}</p> : <p className="hint">Run a source to see its summary here.</p>;

  return (
    <div className="summary-panel">
      {config?.file && (
        <p className="hint" style={{ margin: "0 0 8px" }}>
          Config: <span className="mono">{config.file}</span>
          {config.calibration ? <> · calibration <span className="mono">{config.calibration}</span></> : " · no calibration file"}
          {config.evalCycle ? ` · eval cycle ${config.evalCycle} s` : ""}
        </p>
      )}
      {summary.run_settings?.processing_fps && (
        <p className="hint" style={{ margin: "0 0 8px" }}>
          Fixed settings: {summary.run_settings.realtime ? "real-time" : "as fast as possible"} · {summary.run_settings.processing_fps} fps processing ·
          cycle {summary.run_settings.eval_cycle_seconds ?? summary.run_settings.cycle_seconds} s · model <span className="mono">{summary.run_settings.detection_model}</span>
          {summary.geometry && (
            <>
              {" "}· head-width line {summary.geometry.ready ? "ready" : "NOT ready (pair scores capped)"}, {summary.geometry.samples} people
              ({summary.geometry.loaded_samples} from earlier runs) · geometry: {summary.run_settings.geometry_learning ? "learning" : "frozen"}
            </>
          )}
          . The same clip gives the same numbers in the CLI and here when it starts from the same saved geometry; a learning run updates it.
        </p>
      )}
      <StepChart points={summary.timeline} />
      {summary.stats ? (
        <div className="stat-grid">
          <div><div className="stat-n mono">{summary.stats.max_queue_people}</div><div className="hint">peak people</div></div>
          <div><div className="stat-n mono">{summary.stats.mean_queue_people}</div><div className="hint">mean people</div></div>
          <div><div className="stat-n mono">{summary.stats.mean_queue_parties}</div><div className="hint">mean customers</div></div>
          <div><div className="stat-n mono">{summary.duration_seconds}s</div><div className="hint">duration · {summary.states} readings</div></div>
        </div>
      ) : (
        <p className="hint">No readings were published (the run was too short).</p>
      )}
      {summary.timeline.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="table">
            <thead><tr><th>Time</th><th className="num">Customers</th><th className="num">People</th><th className="num">Confidence</th><th>Camera</th></tr></thead>
            <tbody>
              {summary.timeline.map((p) => (
                <tr key={p.state_version}>
                  <td className="mono">{p.t.toFixed(1)} s</td>
                  <td className="num mono">
                    {p.queue_parties}
                    {p.party_count_range && p.party_count_range[0] !== p.party_count_range[1] ? ` (${p.party_count_range[0]}–${p.party_count_range[1]})` : ""}
                  </td>
                  <td className="num mono">{p.queue_people}</td>
                  <td className="num mono">{p.confidence.toFixed(2)}</td>
                  <td>{p.camera_health}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="gt-details" open={Boolean(summary.accuracy)}>
        <summary>Check accuracy against a human count</summary>
        <div className="field" style={{ marginTop: 10 }}>
          <label htmlFor="gt">Human count as YAML (optional)</label>
          <textarea id="gt" className="gt" rows={3} value={gtText} placeholder={GT_PLACEHOLDER} onChange={(e) => setGtText(e.target.value)} />
          <div className="hint">t = seconds into the run; compared with the latest reading at or before t.</div>
          <button className="btn sm" style={{ marginTop: 10 }} onClick={() => checkAccuracy(gtText)} disabled={!gtText.trim()}>Compute accuracy</button>
        </div>
      </details>
      {summary.accuracy && [["People", summary.accuracy], ["Parties", summary.accuracy.parties]].map(([label, acc]) =>
        acc && acc.samples > 0 ? (
          <div key={label} className="stat-grid" style={{ marginTop: 14 }}>
            <div><div className="stat-n mono">{acc.mae ?? "–"}</div><div className="hint">{label}: mean abs. error</div></div>
            <div><div className="stat-n mono">{acc.bias ?? "–"}</div><div className="hint">bias (+ = overcount)</div></div>
            <div><div className="stat-n mono">{acc.exact_match_rate ?? "–"}</div><div className="hint">exact match</div></div>
            <div><div className="stat-n mono">{acc.within_one_rate ?? "–"}</div><div className="hint">within ±1</div></div>
            <div className="hint" style={{ gridColumn: "1 / -1" }}>
              {acc.compared} of {acc.samples} {label.toLowerCase()} samples compared
              {acc.unmatched ? ` (${acc.unmatched} before the first reading)` : ""}
            </div>
          </div>
        ) : null
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
