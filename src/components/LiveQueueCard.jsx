import { useEffect, useState } from "react";
import { Person } from "./Icons.jsx";
import { partyColour } from "../config/partyColours.js";
import RunSummaryPanel, { useRunSummary } from "./RunSummaryCard.jsx";

const MAX_ICONS = 12; // person icons drawn for the queue; more people show as "+N"

// One-line status for the header pill.
function status(job, vision) {
  if (!job) return vision.running ? { text: "Starting", tone: "ok", live: true } : { text: "Idle", tone: "idle", live: false };
  if (job.status === "running") return { text: "Live", tone: "ok", live: true };
  if (job.status === "finished") return { text: "Finished", tone: "idle", live: false };
  if (job.status === "stopped") return { text: "Stopped", tone: "idle", live: false };
  return { text: "Error", tone: "bad", live: false };
}

const healthTone = { healthy: "ok", degraded: "warn", offline: "bad" };
const confidenceTone = (c) => (c >= 0.7 ? "ok" : c >= 0.4 ? "warn" : "bad");
const kindLabel = (job) => (job.file_kind === "image" ? "Image" : job.file_kind === "video" ? "Video" : "Live camera");

// One icon per person. When parties are known, people of one party share a colour and sit together.
function People({ count, parties }) {
  if (parties?.length) {
    let left = MAX_ICONS;
    const groups = parties.map((p) => {
      const shown = Math.min(p.track_ids.length, Math.max(left, 0));
      left -= shown;
      return { ...p, shown };
    });
    const hidden = parties.reduce((n, p) => n + p.track_ids.length, 0) - groups.reduce((n, g) => n + g.shown, 0);
    return (
      <div className="people-row" aria-hidden="true">
        {groups.filter((g) => g.shown > 0).map((g) => (
          <span key={g.party_id} className="party-group" style={{ borderColor: partyColour(g.party_id) }}>
            {Array.from({ length: g.shown }, (_, i) => (
              <span key={i} className="person-chip" style={{ background: partyColour(g.party_id), color: "#fff" }}><Person /></span>
            ))}
          </span>
        ))}
        {hidden > 0 && <span className="person-more">+{hidden}</span>}
      </div>
    );
  }
  const shown = Math.min(count, MAX_ICONS);
  return (
    <div className="people-row" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="person-chip"><Person /></span>
      ))}
      {count > MAX_ICONS && <span className="person-more">+{count - MAX_ICONS}</span>}
    </div>
  );
}

// Parties tile: the count, the range when it is not certain, and one coloured dot per party.
function PartiesTile({ state, parties }) {
  const range = state.party_count_range;
  const wide = range && range.min !== range.max;
  const off = state.grouping_status === "unavailable";
  const uncertain = state.grouping_status === "uncertain";
  return (
    <div className="kpi">
      <div className="kpi-label">Parties</div>
      <div className="kpi-value mono">
        {state.queue_parties}
        {wide && (
          <span className={`kpi-range${uncertain ? " uncertain" : ""}`} title={uncertain ? `Uncertain: between ${range.min} and ${range.max} parties` : "Possible range"}>
            {" "}({range.min}–{range.max})
          </span>
        )}
      </div>
      {off ? (
        <div className="hint">grouping off</div>
      ) : parties?.length ? (
        <div className="party-dots">
          {parties.map((p) => (
            <span
              key={p.party_id}
              className="party-dot"
              style={{ background: partyColour(p.party_id) }}
              title={`Party ${p.party_id}: ${p.track_ids.length} ${p.track_ids.length === 1 ? "person" : "people"}, cohesion ${p.cohesion.toFixed(2)}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

// What the camera sees right now (tab "Live queue") and what the last run found (tab "Run summary").
// `vision` is useVisionJob(). Start / Stop and the source live in SourceControls, above the wait time.
export default function LiveQueueCard({ vision }) {
  const { job } = vision;
  const state = job?.state;
  const pairs = job?.pairs ?? [];
  const best = pairs.length ? Math.max(...pairs.map((p) => p.score)) : null;
  const st = status(job, vision);
  const starting = !job && vision.running; // Start was pressed, the first /state has not arrived yet

  const [tab, setTab] = useState("live"); // "live" | "summary"
  const run = useRunSummary(vision);
  const hasSummary = Boolean(run.summary);
  useEffect(() => {
    if (!hasSummary) setTab("live"); // a new run started: back to the live numbers
  }, [hasSummary]);

  return (
    <section className="card live-card" aria-label="Live queue">
      <div className="live-head">
        <div className="live-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "live"} className={`live-tab${tab === "live" ? " active" : ""}`} onClick={() => setTab("live")}>
            Live queue
          </button>
          <button
            role="tab"
            aria-selected={tab === "summary"}
            className={`live-tab${tab === "summary" ? " active" : ""}`}
            disabled={!hasSummary}
            title={hasSummary ? "What the last run found" : "Available after a run ends"}
            onClick={() => setTab("summary")}
          >
            Run summary
            {hasSummary && tab !== "summary" && <span className="tab-dot" aria-label="new" />}
          </button>
        </div>
        <span className={`pill ${st.tone}`}>
          {st.live && <span className="live-dot" />}
          {st.text}
        </span>
      </div>

      <div className="live-body">
      {tab === "summary" && <RunSummaryPanel run={run} />}

      {tab === "live" && (
        <>
          {starting && (
            <div className="live-waiting">
              <div className="skeleton" style={{ width: 120, height: 56 }} />
              <div className="hint">Starting. The model takes a few seconds to load.</div>
            </div>
          )}

          {!job && !starting && (
            <div className="live-empty">
              <div className="live-empty-icon"><Person /></div>
              <div className="live-empty-text">
                <div className="live-empty-title">No queue source running</div>
                <div className="hint">Pick a source above to count the people in line.</div>
              </div>
            </div>
          )}

          {job && (
            <>
              {job.error && <p className="error">{job.error}</p>}
              {state ? (
                <>
                  <div className="live-count">
                    <span className="live-number mono">{state.queue_people}</span>
                    <span className="live-label">{state.queue_people === 1 ? "person" : "people"} in line</span>
                  </div>
                  {state.queue_people > 0 && <People count={state.queue_people} parties={job.parties} />}

                  <div className="kpis">
                    <PartiesTile state={state} parties={job.parties} />
                    <div className="kpi">
                      <div className="kpi-label">Confidence</div>
                      <div className="kpi-value mono">{Math.round(state.confidence * 100)}%</div>
                      <div className={`meter ${confidenceTone(state.confidence)}`}><i style={{ width: `${Math.round(state.confidence * 100)}%` }} /></div>
                    </div>
                    <div className="kpi">
                      <div className="kpi-label">Camera</div>
                      <span className={`pill ${healthTone[state.camera_health] ?? "idle"}`}>{state.camera_health}</span>
                    </div>
                    <div className="kpi">
                      <div className="kpi-label">Pairs</div>
                      {job.pairing_enabled ? (
                        <>
                          <div className="kpi-value mono">{pairs.length}</div>
                          <div className="hint">{best !== null ? `best match ${best.toFixed(2)}` : "none yet"}</div>
                        </>
                      ) : (
                        <div className="hint">off: not calibrated</div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                job.status === "running" && (
                  <div className="live-waiting">
                    <div className="skeleton" style={{ width: 120, height: 56 }} />
                    <div className="hint">Waiting for the first reading. The model takes a few seconds to load.</div>
                  </div>
                )
              )}

              <div className="live-foot">
                <span>{kindLabel(job)} · {job.video_time_seconds.toFixed(0)} s</span>
                {state && <span>reading #{state.state_version}</span>}
              </div>
              {job.progress_percent != null && (
                <div className="bar" aria-label="Progress"><i style={{ width: `${job.progress_percent}%` }} /></div>
              )}
            </>
          )}
        </>
      )}
      </div>
    </section>
  );
}
