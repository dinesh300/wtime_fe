import { visionStreamUrl } from "../api/vision.js";
import { VideoCam } from "./Icons.jsx";

// The camera: the queue-vision annotated stream while a queue source is running, otherwise a placeholder.
// `job` is the running job's /state (from useVisionJob), or null.
export default function CameraCard({ job, title = "Counter & check-in queue", startHint = "Choose a queue source below and press Start" }) {
  const people = job?.state?.queue_people;
  return (
    <section className="card video-card">
      <div className="video-bar">
        <b>{title}</b>
        <span>{job ? `${job.status === "running" ? "Live" : job.status} · ${people ?? "…"} in line` : "Live streaming"}</span>
      </div>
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
    </section>
  );
}
