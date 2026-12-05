import { visionStreamUrl } from "../api/vision.js";
import AreaEditor, { editorBlocker } from "./AreaEditor.jsx";
import { VideoCam } from "./Icons.jsx";

// The camera: the queue-vision annotated stream while a queue source is running, otherwise a placeholder.
// `job` is the running job's /state (from useVisionJob), or null.
// `editor` is null (closed) or { tab: "areas" | "calib" }; the Dashboard owns it so the setup warnings can open it too.
export default function CameraCard({ job, vision, storeId, visionStore, editor, setEditor, title = "Counter & check-in queue", startHint = "Choose a queue source below and press Start" }) {
  const people = job?.state?.queue_people;
  const customers = job?.state?.queue_parties;
  const editing = Boolean(editor);
  const blocker = editorBlocker(vision);
  return (
    <section className="card video-card">
      <div className="video-bar">
        <b>{title}</b>
        <span>
          {job ? `${job.status === "running" ? "Live" : job.status} · ${customers ?? "…"} customers · ${people ?? "…"} people` : "Live streaming"}
          {vision && storeId && !editing && (
            <button
              className="btn ghost sm edit-areas"
              disabled={Boolean(blocker)}
              title={blocker ?? "Draw the queue, counter and staff areas, or calibrate the floor"}
              onClick={() => setEditor({ tab: "areas" })}
            >
              Edit areas
            </button>
          )}
        </span>
      </div>
      {editing ? (
        <AreaEditor key={editor.tab} storeId={storeId} visionStore={visionStore} source={vision.source} fileId={vision.source === "webcam" ? undefined : vision.fileId} initialTab={editor.tab} onClose={() => setEditor(null)} />
      ) : (
      <div className="video-area demo-video">
        {job ? (
          <img key={job.job_id} src={visionStreamUrl(job.job_id)} alt="Live camera stream" />
        ) : (
          <div className="placeholder">
            <div className="ph-icon"><VideoCam /></div>
            <div style={{ fontSize: 18 }}>Live camera stream</div>
            <div style={{ fontSize: 14, color: "var(--dim)" }}>{startHint}</div>
            <div style={{ fontSize: 12, color: "var(--dim)" }}>The first frame can take ~20 s while the model loads</div>
          </div>
        )}
      </div>
      )}
    </section>
  );
}
