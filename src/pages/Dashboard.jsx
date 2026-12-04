import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getWait, getStores } from "../api/api.js";
import { visionStreamUrl } from "../api/vision.js";
import useVisionJob from "../hooks/useVisionJob.js";
import LiveQueueCard from "../components/LiveQueueCard.jsx";
import QueueSourceCard from "../components/QueueSourceCard.jsx";
import { Counter, VideoCam } from "../components/Icons.jsx";

// The camera: the queue-vision annotated stream while a queue source is running, otherwise a placeholder.
function VideoCard({ job }) {
  const people = job?.state?.queue_people;
  return (
    <section className="card video-card">
      <div className="video-bar">
        <b>Counter &amp; check-in queue</b>
        <span>{job ? `Live · ${people ?? "…"} in line` : "Live streaming"}</span>
      </div>
      <div className="video-area demo-video">
        {job ? (
          <img key={job.job_id} src={visionStreamUrl(job.job_id)} alt="Live camera stream" />
        ) : (
          <div className="placeholder">
            <div className="ph-icon"><VideoCam /></div>
            <div style={{ fontSize: 18 }}>Live camera stream</div>
            <div style={{ fontSize: 14, color: "var(--dim)" }}>Choose a queue source below and press Start</div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { storeId } = useParams();
  const vision = useVisionJob(storeId);
  const [wait, setWait] = useState(null);
  const [error, setError] = useState(null);

  // Poll this store's wait; restarts when storeId changes, cleans up on unmount.
  useEffect(() => {
    let active = true;
    setWait(null);
    setError(null);
    const load = () =>
      getWait(storeId)
        .then((w) => active && (setWait(w), setError(null)))
        .catch((e) => active && setError(e.message));
    load();
    const id = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [storeId]);

  const [storeName, setStoreName] = useState("");
  useEffect(() => {
    let active = true;
    getStores()
      .then((list) => active && setStoreName(list.find((s) => s.storeId === storeId)?.name ?? ""))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storeId]);

  const closed = wait?.status === "AFTER_CLOSING";
  const ready = wait?.readyAtDisplay ?? "--";

  return (
    <main className="dash dash-grid">
      <div className="dash-col">
        <VideoCard job={vision.job} />
        <QueueSourceCard vision={vision} storeId={storeId} />
      </div>
      <div className="dash-col">
        <LiveQueueCard vision={vision} />
        <section className="card wait-card">
        {storeName && <div className="store-tag">{storeName}</div>}
        {error && <p className="error">{error}</p>}
        <h2>Estimated time to get your medicine</h2>
        <p className="sub">If you join the line now, this is how long until your prescription is ready to pick up.</p>

        {closed ? (
          <div className="warn-box">Same-day pickup may not be possible</div>
        ) : (
          <>
            <div>
              <span className="big mono">{wait?.waitMinutes ?? "--"}</span>
              <span className="big-unit">min</span>
            </div>
            <div className="ready">Ready by about {ready}</div>
          </>
        )}

        <div className="counters">
          <Counter />
          <span className="n mono">{wait?.openCheckinCounters ?? "-"}</span>
          <span className="t">Check-in counters open now</span>
        </div>

        <div className="divider" />
        <div className="next-title">What happens next</div>
        <ol className="steps">
          <li>
            <span className="circle">1</span>
            <div><div className="step-t">Check in at the counter</div><div className="step-s">Share your details with the staff</div></div>
          </li>
          <li>
            <span className="circle">2</span>
            <div><div className="step-t">We prepare your prescription</div><div className="step-s">Orders are filled in the order they arrive</div></div>
          </li>
          <li>
            <span className="circle last">3</span>
            <div><div className="step-t">Pick up your medicine</div><div className="step-s">Ready by about {ready}</div></div>
          </li>
        </ol>

        <div className="foot">Time updates live as the line moves.</div>
        </section>
      </div>
    </main>
  );
}
