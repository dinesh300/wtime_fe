import { useCallback, useEffect, useRef, useState } from "react";
import {
  getCalibration,
  getGeometry,
  getSnapshot,
  getZones,
  previewCalibration,
  removeCalibration,
  resetGeometry,
  saveCalibration,
  saveZones,
} from "../api/vision.js";
import { toVisionStore } from "../api/vision.js";
import { PARTY_COLOURS } from "../config/partyColours.js";

const ZONE_TOOLS = [
  ["queue", "Queue"],
  ["counter", "Counter"],
  ["staff", "Staff"],
];
const ZONE_COLOUR = { queue: "#2F9BFF", counter: "#2FBF71", staff: "#F2A33A" };
const EMPTY = { queue: [], counter: [], staff: [] };
const DEFAULT_FLOOR = [["0", "0"], ["4", "0"], ["4", "6"], ["0", "6"]];

const round = (n) => Math.round(n * 10) / 10;

function crosses(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

// Same rules as the server, so mistakes show while you draw.
export function zoneProblem(points) {
  if (points.length === 0) return null;
  if (points.length < 3) return "needs at least 3 points";
  const n = points.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (crosses(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return "edges cross each other";
    }
  return null;
}

const toNums = (rows) => rows.map((r) => r.map(Number));
const floorValid = (rows) => rows.every((r) => r.every((v) => v.trim() !== "" && Number.isFinite(Number(v))));

// Why the editor cannot open right now (null = it can). Shared by the camera card and the setup warnings.
export function editorBlocker(vision) {
  if (!vision) return "not available";
  if (vision.disabled || vision.unreachable) return "The queue-vision service is not available";
  if (vision.running) return "Press Stop first";
  if (vision.source !== "webcam" && !vision.fileId) return "Upload or pick a file first";
  return null;
}

// Draw areas and calibrate the floor on one still picture (uploaded image, first frame of an uploaded video, or a
// camera snapshot). `source`/`fileId` come from the source bar. Saves into the store's config files.
export default function AreaEditor({ storeId, visionStore, source, fileId, initialTab = "areas", onClose }) {
  const store = visionStore || toVisionStore(storeId); // the queue-vision config name
  const [snap, setSnap] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState(initialTab); // "areas" | "calib"
  const [note, setNote] = useState(null); // { kind: "ok" | "error", text }

  // areas
  const [zones, setZones] = useState(EMPTY);
  const [savedSize, setSavedSize] = useState(null);
  const [tool, setTool] = useState("queue");

  // calibration
  const [pts, setPts] = useState([]); // up to 4 floor markers, picture pixels
  const [floor, setFloor] = useState(DEFAULT_FLOOR);
  const [arrow, setArrow] = useState([]); // queue direction drawn on the picture: back of the queue -> toward the counter
  const [headOn, setHeadOn] = useState(false);
  const [headPts, setHeadPts] = useState([]);
  const [preview, setPreview] = useState(null);
  const [calibrated, setCalibrated] = useState(false);
  const [geometry, setGeometry] = useState(null); // the store's learned head-width-by-row line (status from the vision server)

  const svgRef = useRef(null);
  const drag = useRef(null);
  const moved = useRef(false);

  // picture
  useEffect(() => {
    let active = true;
    let url = null;
    setSnap(null);
    setLoadError(null);
    getSnapshot({ source, storeId: store, fileId })
      .then((s) => {
        url = s.url;
        active ? setSnap(s) : URL.revokeObjectURL(s.url);
      })
      .catch((e) => active && setLoadError(e.message));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, store, fileId]);

  // what is already saved
  useEffect(() => {
    let active = true;
    getZones(store)
      .then((z) => {
        if (!active) return;
        setZones({ ...EMPTY, ...z.zones });
        setSavedSize(z.frame_size);
      })
      .catch((e) => active && setNote({ kind: "error", text: e.message }));
    getGeometry(store)
      .then((g) => active && setGeometry(g))
      .catch(() => {});
    getCalibration(store)
      .then((c) => {
        if (!active) return;
        setCalibrated(c.calibrated);
        const cal = c.calibration;
        if (cal?.image_points?.length === 4) {
          setPts(cal.image_points);
          if (cal.floor_points_m) setFloor(cal.floor_points_m.map((r) => r.map(String)));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [store]);

  const calibBody = useCallback(() => {
    if (!snap || pts.length !== 4 || arrow.length !== 2 || !floorValid(floor)) return null;
    if (headOn && headPts.length !== 4) return null;
    const body = {
      store_id: store,
      image_points: pts,
      floor_points_m: toNums(floor),
      queue_axis_image: arrow,
      frame_size: [snap.width, snap.height],
    };
    if (headOn) body.head = { image_points: headPts, floor_points_m: toNums(floor) };
    return body;
  }, [snap, pts, floor, arrow, headOn, headPts, store]);

  // live preview while you click / type
  useEffect(() => {
    const body = calibBody();
    if (!body) {
      setPreview(null);
      return undefined;
    }
    let active = true;
    const t = setTimeout(() => {
      previewCalibration(body)
        .then((p) => active && setPreview(p))
        .catch((e) => active && setPreview({ ok: false, error: e.message }));
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [calibBody]);

  const toImage = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return [round(((e.clientX - r.left) / r.width) * snap.width), round(((e.clientY - r.top) / r.height) * snap.height)];
  };

  const clamp = (p) => [Math.min(Math.max(p[0], 0), snap.width), Math.min(Math.max(p[1], 0), snap.height)];

  // what a click on the empty picture adds
  const onStageClick = (e) => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    const p = clamp(toImage(e));
    setNote(null);
    if (tab === "areas") setZones((z) => ({ ...z, [tool]: [...z[tool], p] }));
    else if (pts.length < 4) setPts((a) => [...a, p]);
    else if (headOn && headPts.length < 4) setHeadPts((a) => [...a, p]);
    else if (arrow.length < 2) setArrow((a) => [...a, p]);
  };

  const startDrag = (kind, idx) => (e) => {
    e.stopPropagation();
    drag.current = { kind, idx };
    svgRef.current.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    moved.current = true;
    const p = clamp(toImage(e));
    const put = (arr) => arr.map((q, i) => (i === d.idx ? p : q));
    if (d.kind === "pts") setPts(put);
    else if (d.kind === "head") setHeadPts(put);
    else if (d.kind === "arrow") setArrow(put);
    else setZones((z) => ({ ...z, [d.kind]: put(z[d.kind]) }));
  };
  const endDrag = () => {
    drag.current = null;
  };

  const removeVertex = (kind, idx) => (e) => {
    e.stopPropagation();
    if (kind === "pts") setPts((a) => a.filter((_, i) => i !== idx));
    else if (kind === "head") setHeadPts((a) => a.filter((_, i) => i !== idx));
    else if (kind === "arrow") setArrow((a) => a.filter((_, i) => i !== idx));
    else setZones((z) => ({ ...z, [kind]: z[kind].filter((_, i) => i !== idx) }));
  };

  const problems = Object.fromEntries(ZONE_TOOLS.map(([k]) => [k, zoneProblem(zones[k])]));
  const REQUIRED = ZONE_TOOLS.filter(([k]) => k !== "staff"); // staff is optional
  const zonesOk = REQUIRED.every(([k]) => zones[k].length >= 3) && ZONE_TOOLS.every(([k]) => !problems[k]);
  const sizeDiffers = snap && savedSize && (savedSize[0] !== snap.width || savedSize[1] !== snap.height);

  const doSaveZones = async () => {
    try {
      await saveZones({ store_id: store, zones, frame_size: [snap.width, snap.height] });
      setSavedSize([snap.width, snap.height]);
      setNote({ kind: "ok", text: `Areas saved with the picture size ${snap.width}×${snap.height}.` });
    } catch (e) {
      setNote({ kind: "error", text: e.message });
    }
  };

  const doSaveCalibration = async () => {
    const body = calibBody();
    try {
      await saveCalibration(store, body);
      setCalibrated(true);
      setNote({ kind: "ok", text: "Calibration saved. New runs use the floor distances." });
    } catch (e) {
      setNote({ kind: "error", text: e.message });
    }
  };

  const doRemoveCalibration = async () => {
    try {
      await removeCalibration(store);
      setCalibrated(false);
      setNote({ kind: "ok", text: "Calibration removed." });
    } catch (e) {
      setNote({ kind: "error", text: e.message });
    }
  };

  const setFloorCell = (i, j, v) => setFloor((f) => f.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)));
  const body = calibBody();
  const nextHint =
    pts.length < 4
      ? `Click floor marker ${pts.length + 1} of 4 on the picture`
      : headOn && headPts.length < 4
        ? `Click the head-height point ${headPts.length + 1} of 4 (above each floor marker)`
        : arrow.length < 2
          ? arrow.length === 0
            ? "Draw the queue direction: click where the queue STARTS (the back of the line)"
            : "Now click toward the COUNTER, along the line of the queue"
          : null;

  const svgPts = (arr) => arr.map((p) => p.join(",")).join(" ");
  const r = snap ? Math.max(snap.width, snap.height) / 110 : 6; // marker size follows the picture size

  return (
    <div className="editor">
      <div className="editor-bar">
        <div className="seg" role="tablist" aria-label="Editor">
          <button type="button" role="tab" aria-selected={tab === "areas"} className={tab === "areas" ? "sel" : ""} onClick={() => setTab("areas")}>
            Draw areas
          </button>
          <button type="button" role="tab" aria-selected={tab === "calib"} className={tab === "calib" ? "sel" : ""} onClick={() => setTab("calib")}>
            Calibrate floor
          </button>
        </div>
        <button className="btn ghost sm" onClick={onClose}>Done</button>
      </div>

      <div className="editor-stage">
        {loadError && <div className="editor-msg error">{loadError}</div>}
        {!snap && !loadError && <div className="editor-msg">Getting a picture…</div>}
        {snap && (
          <div className="editor-pic">
            <img src={snap.url} alt="Snapshot to draw on" draggable={false} />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${snap.width} ${snap.height}`}
              onClick={onStageClick}
              onPointerMove={onMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              {ZONE_TOOLS.map(([k]) =>
                zones[k].length ? (
                  <g key={k} opacity={tab === "areas" ? 1 : 0.45}>
                    <polygon points={svgPts(zones[k])} fill={ZONE_COLOUR[k]} fillOpacity="0.2" stroke={ZONE_COLOUR[k]} strokeWidth={r / 4} />
                    {tab === "areas" &&
                      zones[k].map((p, i) => (
                        <circle
                          key={i}
                          cx={p[0]}
                          cy={p[1]}
                          r={r / 2}
                          fill={ZONE_COLOUR[k]}
                          stroke="#fff"
                          strokeWidth={r / 8}
                          style={{ cursor: "grab" }}
                          onPointerDown={startDrag(k, i)}
                          onDoubleClick={removeVertex(k, i)}
                        />
                      ))}
                  </g>
                ) : null,
              )}

              {tab === "areas" && geometry?.line && geometry.frame_size && (
                // expected head width per picture row: a bar at each row, as wide as a head should look there (visual check)
                <g pointerEvents="none" opacity="0.9">
                  {Array.from({ length: 6 }, (_, i) => {
                    const { intercept, slope, row_min, row_max } = geometry.line;
                    const row = row_min + ((row_max - row_min) * i) / 5;
                    const k = snap.width / geometry.frame_size[0];
                    const w = (intercept + slope * row) * k;
                    const y = row * (snap.height / geometry.frame_size[1]);
                    const x0 = snap.width * 0.04;
                    return (
                      <g key={i}>
                        <line x1={x0} y1={y} x2={x0 + w} y2={y} stroke={geometry.ready ? "#FFD400" : "#FF5A5A"} strokeWidth={r / 3} />
                        <line x1={x0} y1={y - r / 2} x2={x0} y2={y + r / 2} stroke="#000" strokeWidth={r / 8} />
                        <line x1={x0 + w} y1={y - r / 2} x2={x0 + w} y2={y + r / 2} stroke="#000" strokeWidth={r / 8} />
                      </g>
                    );
                  })}
                </g>
              )}

              {tab === "calib" && preview?.ok && (
                <g pointerEvents="none">
                  {preview.grid.map((g, i) => (
                    <line key={i} x1={g.p1[0]} y1={g.p1[1]} x2={g.p2[0]} y2={g.p2[1]} stroke="#fff" strokeOpacity={g.major ? 0.8 : 0.35} strokeWidth={g.major ? r / 6 : r / 12} />
                  ))}
                  {preview.poles.map((p, i) => (
                    <line key={i} x1={p.foot[0]} y1={p.foot[1]} x2={p.head[0]} y2={p.head[1]} stroke={PARTY_COLOURS[i % PARTY_COLOURS.length]} strokeWidth={r / 6} />
                  ))}
                  {preview.arrow && (
                    <line x1={preview.arrow[0][0]} y1={preview.arrow[0][1]} x2={preview.arrow[1][0]} y2={preview.arrow[1][1]} stroke="#FFD400" strokeWidth={r / 3} />
                  )}
                </g>
              )}

              {tab === "calib" && arrow.length === 2 && (
                <g pointerEvents="none">
                  <defs>
                    <marker id="queue-arrow-head" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                      <path d="M0,0 L4,2 L0,4 z" fill="#FF8A00" />
                    </marker>
                  </defs>
                  <line x1={arrow[0][0]} y1={arrow[0][1]} x2={arrow[1][0]} y2={arrow[1][1]} stroke="#FF8A00" strokeWidth={r / 2.5} markerEnd="url(#queue-arrow-head)" />
                </g>
              )}
              {tab === "calib" &&
                arrow.map((p, i) => (
                  <circle key={`a${i}`} cx={p[0]} cy={p[1]} r={r / 2} fill="#FF8A00" stroke="#000" strokeWidth={r / 8} style={{ cursor: "grab" }} onPointerDown={startDrag("arrow", i)} onDoubleClick={removeVertex("arrow", i)} />
                ))}
              {tab === "calib" && pts.length > 1 && <polygon points={svgPts(pts)} fill="none" stroke="#FFD400" strokeWidth={r / 6} pointerEvents="none" />}
              {tab === "calib" &&
                pts.map((p, i) => (
                  <g key={i} onPointerDown={startDrag("pts", i)} onDoubleClick={removeVertex("pts", i)} style={{ cursor: "grab" }}>
                    <circle cx={p[0]} cy={p[1]} r={r / 1.6} fill="#FFD400" stroke="#000" strokeWidth={r / 8} />
                    <text x={p[0]} y={p[1]} fontSize={r} textAnchor="middle" dominantBaseline="central" fontWeight="700" pointerEvents="none">
                      {i + 1}
                    </text>
                  </g>
                ))}
              {tab === "calib" &&
                headOn &&
                headPts.map((p, i) => (
                  <g key={i} onPointerDown={startDrag("head", i)} onDoubleClick={removeVertex("head", i)} style={{ cursor: "grab" }}>
                    <circle cx={p[0]} cy={p[1]} r={r / 1.6} fill="#FF5C8A" stroke="#000" strokeWidth={r / 8} />
                    <text x={p[0]} y={p[1]} fontSize={r} textAnchor="middle" dominantBaseline="central" fontWeight="700" pointerEvents="none">
                      {i + 1}
                    </text>
                  </g>
                ))}
            </svg>
          </div>
        )}
      </div>

      <div className="editor-panel">
        {source === "webcam" && snap && <div className="source-message hint">Camera snapshot: {snap.width}×{snap.height}</div>}
        {sizeDiffers && (
          <div className="source-message hint">
            Saved areas were drawn on a {savedSize[0]}×{savedSize[1]} picture; this one is {snap.width}×{snap.height}. Saving replaces them.
          </div>
        )}

        {tab === "areas" ? (
          <>
            <div className="editor-row">
              <div className="seg" role="tablist" aria-label="Area to draw">
                {ZONE_TOOLS.map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={tool === k} className={tool === k ? "sel" : ""} onClick={() => setTool(k)}>
                    <i className="dot" style={{ background: ZONE_COLOUR[k] }} /> {label}
                    {problems[k] ? " ⚠" : ""}
                  </button>
                ))}
              </div>
              <button className="btn ghost sm" disabled={!zones[tool].length} onClick={() => setZones((z) => ({ ...z, [tool]: z[tool].slice(0, -1) }))}>
                Undo
              </button>
              <button className="btn ghost sm" disabled={!zones[tool].length} onClick={() => setZones((z) => ({ ...z, [tool]: [] }))}>
                Clear
              </button>
              <button className="btn sm" disabled={!snap || !zonesOk} onClick={doSaveZones}>
                Save areas
              </button>
            </div>
            <div className="editor-row">
              <span className="source-message hint" style={{ margin: 0 }}>
                {geometry
                  ? geometry.ready
                    ? `Head-width line: ready (${geometry.samples} people measured, fit R² ${geometry.r2}).`
                    : `Head-width line: not ready - ${geometry.reason || "no data yet"} (${geometry.samples} people measured${geometry.r2 != null ? `, R² ${geometry.r2}` : ""}). Pair scores stay below "together" until it is.`
                  : "Head-width line: no data yet."}
                {geometry?.line ? " Bars on the picture = expected head width per row." : ""}
              </span>
              <button
                className="btn ghost sm"
                disabled={!geometry || geometry.samples === 0}
                onClick={async () => {
                  try {
                    await resetGeometry(store);
                    setGeometry(await getGeometry(store));
                    setNote({ kind: "ok", text: "Geometry reset: the next runs learn it afresh." });
                  } catch (e) {
                    setNote({ kind: "error", text: e.message });
                  }
                }}
              >
                Reset geometry
              </button>
            </div>
            <div className="source-message hint">
              Draw each area around where people's heads appear in the picture (not their feet). Click the picture to add corners; drag a corner to move it; double-click a corner to remove it.
              {ZONE_TOOLS.filter(([k]) => problems[k]).map(([k, l]) => ` ${l}: ${problems[k]}.`)}
            </div>
            {!zonesOk && (
              <div className="source-message error">
                Save needs the Queue and Counter areas with at least 3 corners each (Staff is optional). Still to draw:{" "}
                {REQUIRED.filter(([k]) => zones[k].length < 3).map(([k, l]) => `${l} (${zones[k].length}/3 corners)`).join(", ") || "fix the warnings above"}.
                Pick the area in the tabs above, then click on the picture.
              </div>
            )}
          </>
        ) : (
          <>
            <div className="editor-grid">
              <span />
              <span className="hd">Floor x (m)</span>
              <span className="hd">Floor y (m)</span>
              {floor.map((row, i) => [
                <span key={`l${i}`} className="hd">Marker {i + 1}{pts[i] ? "" : " (not placed)"}</span>,
                ...row.map((v, j) => (
                  <input key={`${i}${j}`} className="num" inputMode="decimal" aria-label={`Marker ${i + 1} ${j ? "y" : "x"} in metres`} value={v} onChange={(e) => setFloorCell(i, j, e.target.value)} />
                )),
              ])}
              <span className="hd">Queue direction</span>
              <span className="hd" style={{ gridColumn: "span 2" }}>{arrow.length === 2 ? "arrow drawn (orange)" : `arrow: ${arrow.length}/2 points`}</span>
            </div>
            <div className="editor-row">
              <label className="source-switch">
                <button
                  type="button"
                  role="switch"
                  aria-checked={headOn}
                  aria-label="Add head marks"
                  className={`switch${headOn ? " on" : ""}`}
                  onClick={() => {
                    setHeadOn(!headOn);
                    setHeadPts([]);
                  }}
                />
                <span>Head marks (optional)</span>
              </label>
              <button className="btn ghost sm" disabled={!pts.length && !headPts.length && !arrow.length} onClick={() => (arrow.length ? setArrow((a) => a.slice(0, -1)) : headOn && headPts.length ? setHeadPts((a) => a.slice(0, -1)) : setPts((a) => a.slice(0, -1)))}>
                Undo
              </button>
              <button className="btn ghost sm" onClick={() => { setPts([]); setHeadPts([]); setArrow([]); }} disabled={!pts.length && !arrow.length}>
                Clear
              </button>
              <button className="btn ghost sm" onClick={doRemoveCalibration} disabled={!calibrated}>
                Remove saved
              </button>
              <button className="btn sm" disabled={!body || preview?.ok !== true} onClick={doSaveCalibration}>
                Save calibration
              </button>
            </div>
            <div className={preview && !preview.ok ? "source-message error" : "source-message hint"}>
              {nextHint ||
                (preview ? (preview.ok ? preview.head_plane?.text || "Calibration looks valid." : preview.error) : "Fill in the floor coordinates.")}
              {calibrated && " · A calibration is saved for this store."}
            </div>
          </>
        )}
        {note && <div className={note.kind === "ok" ? "source-message ok" : "source-message error"}>{note.text}</div>}
      </div>
    </div>
  );
}
