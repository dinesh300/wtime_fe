import { Link } from "react-router-dom";
import Card from "./Card.jsx";

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

// Where the queue count comes from: the live camera or an uploaded video. `vision` is the useVisionJob() result.
export default function QueueSourceCard({ vision, storeId }) {
  const v = vision;
  const file = v.source === "file";

  let notice = null;
  if (v.disabled) notice = "The queue source is disabled: set dev_mode: true on the queue-vision server.";
  else if (v.unreachable) notice = "The queue-vision service is not reachable (expected on port 8001).";

  return (
    <Card title="Queue source">
      <div className="seg">
        <button type="button" className={!file ? "sel" : ""} onClick={() => v.setSource("webcam")} disabled={v.running}>
          Live camera
        </button>
        <button type="button" className={file ? "sel" : ""} onClick={() => v.setSource("file")} disabled={v.running}>
          Video file
        </button>
      </div>

      {file ? (
        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="queue-clip">Video (mp4, mov, avi)</label>
          <input
            id="queue-clip"
            type="file"
            accept=".mp4,.mov,.avi,video/mp4,video/quicktime,video/x-msvideo"
            disabled={v.running || v.uploading || v.disabled}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              v.upload(f);
            }}
          />
          {v.uploading && <div className="hint">Uploading…</div>}
          {v.files?.length > 0 && (
            <div className="inbox" style={{ marginTop: 12 }}>
              <select className="select" aria-label="Uploaded video" value={v.fileId} disabled={v.running} onChange={(e) => v.setFileId(e.target.value)}>
                {v.files.map((f) => (
                  <option key={f.file_id} value={f.file_id}>
                    {f.file_id.slice(0, 8)}… · {mb(f.size_bytes)} · {new Date(f.modified).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
          )}
          {v.files?.length === 0 && <div className="hint">No videos yet. Choose a file to upload it.</div>}
          <div className="switch-row">
            <div>
              <div className="l">Play at real speed</div>
              <div className="hint">Off processes the video as fast as possible.</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={v.realtime}
              aria-label="Play at real speed"
              className={`switch${v.realtime ? " on" : ""}`}
              disabled={v.running}
              onClick={() => v.setRealtime(!v.realtime)}
            />
          </div>
        </div>
      ) : (
        <div className="hint" style={{ marginTop: 14 }}>Uses the camera configured on the queue-vision server.</div>
      )}

      <div className="actions" style={{ marginTop: 18 }}>
        <button className="btn" onClick={v.start} disabled={!v.canStart}>Start</button>
        <button className="btn" onClick={v.stop} disabled={!v.running}>Stop</button>
        <Link className="link" to={`/stores/${storeId}/vision-demo`}>Full demo (summary, accuracy)</Link>
      </div>
      {notice && <p className="hint" style={{ marginTop: 10 }}>{notice}</p>}
      {v.error && <p className="error">{v.error}</p>}
    </Card>
  );
}
