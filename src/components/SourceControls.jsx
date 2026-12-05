import { useRef } from "react";

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const ACCEPT = {
  video: ".mp4,.mov,.avi,video/mp4,video/quicktime,video/x-msvideo",
  image: ".jpg,.jpeg,.png,image/jpeg,image/png",
};
const SOURCES = [
  ["webcam", "Live camera"],
  ["video", "Video"],
  ["image", "Image"],
];
const START_LABEL = { webcam: "Start live camera", video: "Start video", image: "Count image" };
const IMAGE_HINT = "A picture is held for a few seconds so the people in it are counted once.";

// Where the queue count comes from, and Start / Stop. One slim bar above the wait time.
// The bar ALWAYS has the same two rows, so switching tabs or starting a run never moves the cards below it.
// `vision` is the useVisionJob() result.
export default function SourceControls({ vision }) {
  const v = vision;
  const picker = useRef(null);
  const isFile = v.source !== "webcam";

  let notice = null;
  if (v.disabled) notice = "The queue source is disabled: set dev_mode: true on the queue-vision server.";
  else if (v.unreachable) notice = "The queue-vision service is not reachable (expected on port 8001).";
  const message = notice || v.error; // shown in place of the hint, so it does not add a row

  return (
    <section className="card source-bar" aria-label="Queue source">
      <div className="source-row">
        <div className="seg" role="tablist" aria-label="Queue source">
          {SOURCES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={v.source === key}
              className={v.source === key ? "sel" : ""}
              disabled={v.running}
              onClick={() => v.setSource(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {v.running ? (
          <button className="btn ghost sm" onClick={v.stop}>Stop</button>
        ) : (
          <button className="btn sm" onClick={v.start} disabled={!v.canStart} title={v.source === "image" ? IMAGE_HINT : undefined}>
            {START_LABEL[v.source]}
          </button>
        )}
      </div>

      <div className="source-row source-files">
        {message ? (
          <div className={v.error && !notice ? "source-message error" : "source-message hint"}>{message}</div>
        ) : !isFile ? (
          <div className="source-message hint">Uses the camera configured on the queue-vision server.</div>
        ) : (
          <>
            <div className="inbox source-select">
              <select
                className="select"
                aria-label={v.source === "video" ? "Uploaded video" : "Uploaded image"}
                value={v.fileId}
                disabled={v.running || v.uploading || v.visibleFiles.length === 0}
                onChange={(e) => v.setFileId(e.target.value)}
              >
                {v.visibleFiles.length === 0 && <option value="">No {v.source}s uploaded yet</option>}
                {v.visibleFiles.map((f) => (
                  <option key={f.file_id} value={f.file_id}>
                    {f.file_id.slice(0, 8)}… · {mb(f.size_bytes)} · {new Date(f.modified).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <input
              ref={picker}
              type="file"
              hidden
              accept={ACCEPT[v.source]}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                v.upload(f);
              }}
            />
            <button
              className="btn ghost sm"
              onClick={() => picker.current?.click()}
              disabled={v.running || v.uploading || v.disabled}
              title={v.source === "image" ? IMAGE_HINT : undefined}
            >
              {v.uploading ? "Uploading…" : `Upload ${v.source}`}
            </button>
            {v.source === "video" && (
              <label className="source-switch" title="Evaluation run: as fast as possible, 2 s grouping cycle, geometry frozen - repeated runs of a clip give identical numbers (demo only)">
                <button
                  type="button"
                  role="switch"
                  aria-checked={v.evaluation}
                  aria-label="Evaluation run"
                  className={`switch${v.evaluation ? " on" : ""}`}
                  disabled={v.running}
                  onClick={() => v.setEvaluation(!v.evaluation)}
                />
                <span>Evaluation run</span>
              </label>
            )}
            {v.source === "video" && (
              <label className="source-switch">
                <button
                  type="button"
                  role="switch"
                  aria-checked={v.loop}
                  aria-label="Loop the video"
                  className={`switch${v.loop ? " on" : ""}`}
                  disabled={v.running}
                  onClick={() => v.setLoop(!v.loop)}
                />
                <span>Loop</span>
              </label>
            )}
          </>
        )}
      </div>
    </section>
  );
}
