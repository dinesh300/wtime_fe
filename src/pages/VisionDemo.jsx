import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import Card from "../components/Card.jsx";
import {
  getJobState,
  getSummary,
  listFiles,
  postGroundTruth,
  startJob,
  stopJob,
  uploadFile,
  visionStreamUrl,
} from "../api/vision.js";

const POLL_MS = 1000;
const GT_PLACEHOLDER = "samples:\n  - {t: 30, queue_people: 4}\n  - {t: 60, queue_people: 5}";

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function StepChart({ points }) {
  if (points.length < 2) return null;
  const W = 600, H = 120, P = 10;
  const maxT = Math.max(...points.map((p) => p.t)) || 1;
  const maxY = Math.max(1, ...points.map((p) => p.queue_people));
  const x = (t) => P + ((W - 2 * P) * t) / maxT;
  const y = (v) => H - P - ((H - 2 * P) * v) / maxY;
  let d = `M ${x(points[0].t)} ${y(points[0].queue_people)}`;
  for (let i = 1; i < points.length; i++) d += ` H ${x(points[i].t)} V ${y(points[i].queue_people)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="People in queue over time">
      <path d={d} fill="none" stroke="var(--brand)" strokeWidth="2" />
      <text x={P} y={12} fontSize="11" fill="var(--muted)">max {maxY}</text>
      <text x={W - P} y={H - 2} fontSize="11" fill="var(--muted)" textAnchor="end">{maxT.toFixed(0)} s</text>
    </svg>
  );
}

export default function VisionDemo() {
  const { storeId: routeStore } = useParams();
  // frontend ids look like STORE-001; the vision configs are named store_001
  const toVisionStore = (id) => id.toLowerCase().replace(/-/g, "_");
  const [visionStore, setVisionStore] = useState(toVisionStore(routeStore));
  const [source, setSource] = useState("file");
  const [realtime, setRealtime] = useState(true);
  const [files, setFiles] = useState(null);
  const [fileId, setFileId] = useState("");
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null);
  const [summary, setSummary] = useState(null);
  const [gtText, setGtText] = useState("");

  const running = job?.status === "running" || (jobId && !job);
  const runningJobRef = useRef(null);
  runningJobRef.current = running ? jobId : null;

  useEffect(() => setVisionStore(toVisionStore(routeStore)), [routeStore]);

  const refreshFiles = useCallback(
    () =>
      listFiles()
        .then((list) => {
          setFiles(list);
          setDisabled(false);
          setFileId((cur) => cur || list[0]?.file_id || "");
        })
        .catch((e) => (e.status === 403 ? setDisabled(true) : setError(e.message))),
    []
  );
  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  // Poll the running job; fetch the summary once it ends.
  useEffect(() => {
    if (!jobId) return;
    let active = true;
    const tick = () =>
      getJobState(jobId)
        .then((s) => {
          if (!active) return;
          setJob(s);
          if (s.status !== "running") {
            clearInterval(timer);
            getSummary(jobId).then((sm) => active && setSummary(sm)).catch((e) => active && setError(e.message));
          }
        })
        .catch((e) => active && (setError(e.message), clearInterval(timer)));
    const timer = setInterval(tick, POLL_MS);
    tick();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [jobId]);

  // Leaving the page must not leave the webcam running.
  useEffect(
    () => () => {
      if (runningJobRef.current) stopJob(runningJobRef.current).catch(() => {});
    },
    []
  );

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const { file_id } = await uploadFile(file);
      await refreshFiles();
      setFileId(file_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const onStart = async () => {
    setError(null);
    setSummary(null);
    setJob(null);
    try {
      const body = { source, store_id: visionStore, realtime };
      if (source === "file") body.file_id = fileId;
      const { job_id } = await startJob(body);
      setJobId(job_id);
    } catch (err) {
      setError(err.message);
    }
  };

  const onStop = () => jobId && stopJob(jobId).then(setJob).catch((e) => setError(e.message));

  const onGroundTruth = async () => {
    setError(null);
    try {
      await postGroundTruth(jobId, gtText);
      setSummary(await getSummary(jobId));
    } catch (err) {
      setError(err.message);
    }
  };

  if (disabled) {
    return (
      <main className="cfg">
        <h1 className="page-title">Vision demo</h1>
        <div className="info">
          The demo is disabled. Set <b>dev_mode: true</b> in the queue-vision store config and restart it.
        </div>
      </main>
    );
  }

  const state = job?.state;
  const canStart = !running && (source === "webcam" || fileId);

  return (
    <main className="cfg">
      <h1 className="page-title">Vision demo · {routeStore}</h1>
      <div className="demo-grid">
        <div className="demo-col">
          <Card title="Source">
            <div className="seg">
              <button type="button" className={source === "file" ? "sel" : ""} onClick={() => setSource("file")} disabled={running}>
                Upload a video
              </button>
              <button type="button" className={source === "webcam" ? "sel" : ""} onClick={() => setSource("webcam")} disabled={running}>
                Server webcam
              </button>
            </div>

            {source === "file" && (
              <div className="field" style={{ marginTop: 14 }}>
                <label htmlFor="clip-upload">Video file (mp4, mov, avi)</label>
                <input id="clip-upload" type="file" accept=".mp4,.mov,.avi,video/mp4,video/quicktime,video/x-msvideo" onChange={onUpload} disabled={running || uploading} />
                {uploading && <div className="hint">Uploading…</div>}
                {files && files.length > 0 && (
                  <div className="inbox" style={{ marginTop: 12 }}>
                    <select value={fileId} onChange={(e) => setFileId(e.target.value)} disabled={running} aria-label="Uploaded clip" className="select">
                      {files.map((f) => (
                        <option key={f.file_id} value={f.file_id}>
                          {f.file_id.slice(0, 8)}… · {mb(f.size_bytes)} · {new Date(f.modified).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {files && files.length === 0 && <div className="hint">No clips yet. Choose a file to upload it.</div>}
              </div>
            )}
            {source === "webcam" && <div className="hint" style={{ marginTop: 14 }}>Uses the camera configured on the queue-vision server.</div>}

            <div className="field" style={{ marginTop: 14 }}>
              <label htmlFor="vision-store">Queue-vision store config</label>
              <div className="inbox">
                <input id="vision-store" value={visionStore} onChange={(e) => setVisionStore(e.target.value)} disabled={running} />
              </div>
              <div className="hint">Loads config/&lt;this&gt;.yaml (zones, thresholds) on the vision server.</div>
            </div>

            <div className="switch-row">
              <div>
                <div className="l">Play at real speed</div>
                <div className="hint">Off processes the video as fast as possible.</div>
              </div>
              <button type="button" role="switch" aria-checked={realtime} aria-label="Play at real speed" className={`switch${realtime ? " on" : ""}`} onClick={() => setRealtime(!realtime)} disabled={running || source === "webcam"} />
            </div>

            <div className="actions" style={{ marginTop: 18 }}>
              <button className="btn" onClick={onStart} disabled={!canStart}>Start</button>
              <button className="btn" onClick={onStop} disabled={!running}>Stop</button>
            </div>
            {error && <p className="error">{error}</p>}
          </Card>

          <section className="card video-card">
            <div className="video-bar">
              <b>Annotated processing</b>
              <span>{job ? job.status : "idle"}</span>
            </div>
            <div className="video-area demo-video">
              {jobId ? (
                <img key={jobId} src={visionStreamUrl(jobId)} alt="Annotated live processing" />
              ) : (
                <div className="placeholder">
                  <div style={{ fontSize: 18 }}>Start a job to see the annotated video</div>
                  <div style={{ fontSize: 14, color: "var(--dim)" }}>The first frame can take ~20 s while the model loads</div>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="demo-col">
          <Card title="Queue state">
            {!job && <p className="hint">{jobId ? "Starting…" : "No job running."}</p>}
            {job && (
              <>
                <div className="stat-row">
                  <span className={`badge ${job.status === "running" || job.status === "finished" ? "ok" : "warn"}`}>{job.status}</span>
                  <span className="mono">{job.video_time_seconds.toFixed(1)} s</span>
                </div>
                {job.progress_percent != null && (
                  <div className="bar" aria-label="Progress"><i style={{ width: `${job.progress_percent}%` }} /></div>
                )}
                {job.error && <p className="error">{job.error}</p>}
                {state ? (
                  <div className="stat-grid">
                    <div><div className="stat-n mono">{state.queue_people}</div><div className="hint">people in queue</div></div>
                    <div><div className="stat-n mono">{state.queue_parties}</div><div className="hint">parties</div></div>
                    <div><div className="stat-n mono">{state.confidence.toFixed(2)}</div><div className="hint">confidence</div></div>
                    <div><div className="stat-n">{state.camera_health}</div><div className="hint">camera health</div></div>
                    <div><div className="stat-n mono">v{state.state_version}</div><div className="hint">{state.grouping_status}</div></div>
                  </div>
                ) : (
                  job.status === "running" && <p className="hint">Waiting for the first state (one per cycle)…</p>
                )}
              </>
            )}
          </Card>

          {summary && (
            <Card title="Summary">
              <StepChart points={summary.timeline} />
              {summary.stats ? (
                <div className="stat-grid">
                  <div><div className="stat-n mono">{summary.stats.max_queue_people}</div><div className="hint">peak people</div></div>
                  <div><div className="stat-n mono">{summary.stats.mean_queue_people}</div><div className="hint">mean people</div></div>
                  <div><div className="stat-n mono">{summary.stats.mean_confidence}</div><div className="hint">mean confidence</div></div>
                  <div><div className="stat-n mono">{summary.duration_seconds}s</div><div className="hint">duration · {summary.states} states</div></div>
                </div>
              ) : (
                <p className="hint">No states were published (job too short?).</p>
              )}
              {summary.timeline.length > 0 && (
                <div className="table-wrap" style={{ maxHeight: 220, overflowY: "auto", marginTop: 14 }}>
                  <table className="table">
                    <thead><tr><th>Time</th><th className="num">People</th><th className="num">Confidence</th><th>Camera</th></tr></thead>
                    <tbody>
                      {summary.timeline.map((p) => (
                        <tr key={p.state_version}>
                          <td className="mono">{p.t.toFixed(1)} s</td>
                          <td className="num mono">{p.queue_people}</td>
                          <td className="num mono">{p.confidence.toFixed(2)}</td>
                          <td>{p.camera_health}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="field" style={{ marginTop: 18 }}>
                <label htmlFor="gt">Ground truth (optional YAML)</label>
                <textarea id="gt" className="gt" rows={4} value={gtText} placeholder={GT_PLACEHOLDER} onChange={(e) => setGtText(e.target.value)} />
                <div className="hint">t = seconds into the video; compared with the latest published state at or before t.</div>
                <button className="btn" style={{ marginTop: 10 }} onClick={onGroundTruth} disabled={!gtText.trim()}>Compute accuracy</button>
              </div>
              {summary.accuracy && (
                <div className="stat-grid" style={{ marginTop: 14 }}>
                  <div><div className="stat-n mono">{summary.accuracy.mae ?? "–"}</div><div className="hint">mean abs. error</div></div>
                  <div><div className="stat-n mono">{summary.accuracy.bias ?? "–"}</div><div className="hint">bias (+ = overcount)</div></div>
                  <div><div className="stat-n mono">{summary.accuracy.exact_match_rate ?? "–"}</div><div className="hint">exact match</div></div>
                  <div><div className="stat-n mono">{summary.accuracy.within_one_rate ?? "–"}</div><div className="hint">within ±1</div></div>
                  <div className="hint" style={{ gridColumn: "1 / -1" }}>
                    {summary.accuracy.compared} of {summary.accuracy.samples} samples compared
                    {summary.accuracy.unmatched ? ` (${summary.accuracy.unmatched} before the first state)` : ""}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}
