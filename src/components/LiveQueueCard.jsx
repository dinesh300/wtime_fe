import Card from "./Card.jsx";

// What the camera sees right now: people in line and how reliable that reading is. `vision` is useVisionJob().
export default function LiveQueueCard({ vision }) {
  const { job } = vision;
  const state = job?.state;
  const pairs = job?.pairs ?? [];
  const strongest = pairs.length ? Math.max(...pairs.map((p) => p.score)) : null;
  const badge = job ? (job.status === "running" || job.status === "finished" ? "ok" : "warn") : "warn";

  return (
    <Card title="Live queue">
      {!job && <p className="hint">No queue source running. Start one under the camera.</p>}
      {job && (
        <>
          <div className="stat-row">
            <span className={`badge ${badge}`}>{job.status}</span>
            <span className="mono">
              {job.source === "webcam" ? "live camera" : "video"} · {job.video_time_seconds.toFixed(0)} s
            </span>
          </div>
          {job.progress_percent != null && (
            <div className="bar" aria-label="Progress"><i style={{ width: `${job.progress_percent}%` }} /></div>
          )}
          {job.error && <p className="error">{job.error}</p>}
          {state ? (
            <>
              <div className="live-big">
                <span className="big mono">{state.queue_people}</span>
                <span className="big-unit">{state.queue_people === 1 ? "person" : "people"} in line</span>
              </div>
              <div className="stat-grid">
                <div><div className="stat-n mono">{state.queue_parties}</div><div className="hint">parties</div></div>
                <div><div className="stat-n mono">{state.confidence.toFixed(2)}</div><div className="hint">confidence</div></div>
                <div><div className="stat-n">{state.camera_health}</div><div className="hint">camera</div></div>
                <div>
                  <div className="stat-n mono">{job.pairing_enabled ? pairs.length : "–"}</div>
                  <div className="hint">
                    {job.pairing_enabled
                      ? strongest !== null
                        ? `pairs · best ${strongest.toFixed(2)}`
                        : "pairs scored"
                      : "pairing off (not calibrated)"}
                  </div>
                </div>
              </div>
            </>
          ) : (
            job.status === "running" && <p className="hint">Waiting for the first reading (the model takes a few seconds to load)…</p>
          )}
        </>
      )}
    </Card>
  );
}
