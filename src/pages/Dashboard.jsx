import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { getWait, getStores } from "../api/api.js";
import useVisionJob from "../hooks/useVisionJob.js";
import LiveQueueCard from "../components/LiveQueueCard.jsx";
import CameraCard from "../components/CameraCard.jsx";
import SourceControls from "../components/SourceControls.jsx";
import { Counter } from "../components/Icons.jsx";

export default function Dashboard() {
  const { storeId } = useParams();
  // ?vision=store_001_test runs / edits another queue-vision config than the default (STORE-001 -> store_001)
  const [searchParams] = useSearchParams();
  const visionStore = /^[A-Za-z0-9_-]+$/.test(searchParams.get("vision") ?? "") ? searchParams.get("vision") : null;
  const vision = useVisionJob(storeId, visionStore);
  const [wait, setWait] = useState(null);
  const [editor, setEditor] = useState(null); // null | { tab: "areas" | "calib" }: the area editor on the camera card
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
        <CameraCard job={vision.job} vision={vision} storeId={storeId} editor={editor} setEditor={setEditor} visionStore={visionStore} startHint="Pick a source at the top right and press Start" />
      </div>
      <div className="dash-col">
        <SourceControls vision={vision} />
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

        {wait?.partiesAhead != null && (
          // what the wait is based on: the count the engine itself used (not the live camera count, which may be newer)
          <div
            className="wait-based"
            title={wait.partiesAheadAt ? `Count received ${new Date(wait.partiesAheadAt).toLocaleTimeString([], { hour12: false })}` : "Default count: no camera reading received yet"}
          >
            Based on {wait.partiesAhead} {wait.partiesAhead === 1 ? "customer" : "customers"} in line
            {vision.job?.state && vision.job.state.queue_parties !== wait.partiesAhead && (
              <span className="hint"> · camera now sees {vision.job.state.queue_parties}</span>
            )}
          </div>
        )}
        <div className="foot">Time updates live as the line moves.</div>
        </section>
        <LiveQueueCard vision={vision} onCalibrate={() => setEditor({ tab: "calib" })} />
      </div>
    </main>
  );
}
