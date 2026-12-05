import { useEffect, useState } from "react";
import { Person } from "./Icons.jsx";
import { partyColour } from "../config/partyColours.js";
import RunSummaryPanel, { useRunSummary } from "./RunSummaryCard.jsx";
import { editorBlocker } from "./AreaEditor.jsx";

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
const pid = (id) => `P${String(id).padStart(3, "0")}`;
const EVENT_TEXT = {
  party_created: (e) => `${pid(e.party_id)} created (${e.track_ids.length} ${e.track_ids.length === 1 ? "person" : "people"})`,
  party_merged: (e) => `${e.other_party_ids.map(pid).join(", ")} merged into ${pid(e.party_id)}`,
  party_split: (e) => `${pid(e.party_id)} split: ${e.other_party_ids.map(pid).join(", ")} separated`,
  party_expired: (e) => `${pid(e.party_id)} left the queue`,
  member_switched: (e) => `${pid(e.party_id)}: tracker ID ${e.track_ids[0]} became ${e.track_ids[1]}`,
  party_confirmed: (e) => `${pid(e.party_id)} confirmed at the counter`,
};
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

// Small fixed-height feed of what changed in the party list (newest first).
function EventFeed({ events }) {
  const shown = [...(events ?? [])].reverse().slice(0, 6);
  return (
    <div className="event-feed" aria-label="Party events">
      {shown.length === 0 ? (
        <div className="hint">No party changes yet</div>
      ) : (
        shown.map((e, i) => (
          <div key={`${e.time}-${e.kind}-${e.party_id}-${i}`} className={`event-row ${e.kind}`} title={e.reason}>
            <span className="event-time mono">{new Date(e.time).toLocaleTimeString([], { hour12: false })}</span>
            <span>{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e)}</span>
          </div>
        ))
      )}
    </div>
  );
}

// Warnings that offer to open the floor calibration, and what the button says.
const CALIBRATE_BUTTON = {}; // grouping is head-based: no setup warning asks for a floor calibration any more

// Setup problems found by queue-vision (no staff area, no calibration, a stationary person at the counter...).
function SetupWarnings({ warnings, onCalibrate, blocker }) {
  if (!warnings?.length) return null;
  return (
    <div className="setup-warnings" role="status">
      {warnings.map((w) => (
        <div key={w.code} className="setup-warning">
          <span>{w.text}</span>
          {CALIBRATE_BUTTON[w.code] && onCalibrate && (
            <button className="btn ghost sm" disabled={Boolean(blocker)} title={blocker ?? undefined} onClick={onCalibrate}>
              {CALIBRATE_BUTTON[w.code]}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// "2 people · 1 adult + 1 child" (a party without known ages is just its people)
export function composition(p) {
  const people = p.track_ids.length;
  const kids = p.children ?? p.child_track_ids?.length ?? 0;
  const adults = p.adults ?? people - kids;
  return kids > 0
    ? `${plural(people, "person", "people")} · ${plural(adults, "adult", "adults")} + ${plural(kids, "child", "children")}`
    : plural(people, "person", "people");
}

// The customers (parties) in line: one row each with its colour, id, people and composition; children still waiting for an adult.
function CustomersList({ parties, pending }) {
  if (!parties?.length && !pending?.length) return null;
  return (
    <ul className="party-list" aria-label="Customers in line">
      {[...parties].sort((a, b) => (a.status === "served") - (b.status === "served")).map((p) => (  // in line first, at the counter last
        <li key={p.party_id} className={`party-row${p.status === "served" ? " served" : ""}`}>
          <span className={`party-dot${p.confirmed ? " confirmed" : ""}`} style={{ background: partyColour(p.party_id) }} />
          <span className="party-id mono">{p.label ?? pid(p.party_id)}</span>
          <span>{composition(p)}</span>
          {p.status === "served" && <span className="hint">at the counter (not counted in line)</span>}
        </li>
      ))}
      {pending?.length > 0 && (
        <li className="party-row pending">
          <span className="party-dot pending" />
          <span>{plural(pending.length, "child", "children")} pending grouping</span>
        </li>
      )}
    </ul>
  );
}

// Grouping status with the range when the count is not certain, e.g. "estimated · 4–5".
function groupingLine(state) {
  const range = state.party_count_range;
  const wide = range && range.min !== range.max;
  if (state.grouping_status === "unavailable") return { text: "grouping unavailable · counting people only", uncertain: true };
  return { text: wide ? `${state.grouping_status} · ${range.min}–${range.max}` : state.grouping_status, uncertain: state.grouping_status === "uncertain" };
}

// What the camera sees right now (tab "Live queue") and what the last run found (tab "Run summary").
// `vision` is useVisionJob(). Start / Stop and the source live in SourceControls, above the wait time.
export default function LiveQueueCard({ vision, onCalibrate }) {
  const { job } = vision;
  const blocker = editorBlocker(vision);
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
              <SetupWarnings warnings={job.warnings} onCalibrate={onCalibrate} blocker={blocker} />
              {state ? (
                <>
                  <div className="live-count">
                    <span className="live-number mono" title="People who arrived together count as one customer">{state.queue_parties}</span>
                    <span className="live-label" title="People who arrived together count as one customer">{state.queue_parties === 1 ? "customer in line" : "customers in line"}</span>
                    <span className="live-sub mono">({plural(state.queue_people, "person", "people")})</span>
                  </div>
                  <div className={`group-status${groupingLine(state).uncertain ? " uncertain" : ""}`}>{groupingLine(state).text}</div>
                  <CustomersList parties={job.parties} pending={job.pending_children} />
                  {state.queue_people > 0 && <People count={state.queue_people} parties={job.parties?.filter((p) => p.status !== "served")} />}

                  <div className="kpis">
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
                  <EventFeed events={job.party_events} />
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
