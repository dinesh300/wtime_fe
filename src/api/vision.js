// queue-vision demo API (dev_mode only). Proxied by Vite: /vision/* -> http://localhost:8001/*
const BASE = "/vision";

async function request(path, options) {
  const res = await fetch(BASE + path, options);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") message = body.detail;
      else if (Array.isArray(body?.detail)) message = body.detail.map((d) => d.msg).join("; ");
    } catch {
      /* keep default message */
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// frontend store ids look like STORE-001; the vision server's config files are named store_001
export const toVisionStore = (storeId) => storeId.toLowerCase().replace(/-/g, "_");

export const visionStreamUrl = (jobId) => `${BASE}/stream/${jobId}`;

// Running job (same shape as getJobState) or { job: null }. Lets a page attach to a job it didn't start.
export const getActiveJob = () => request("/demo/active");

export const listFiles = () => request("/demo/files");

export const uploadFile = (file) => {
  const form = new FormData();
  form.append("file", file); // browser sets the multipart boundary
  return request("/demo/upload", { method: "POST", body: form });
};

export const startJob = (body) => request("/demo/start", json("POST", body));

export const getJobState = (jobId) => request(`/demo/${jobId}/state`);

export const stopJob = (jobId) => request(`/demo/${jobId}/stop`, { method: "POST" });

export const getSummary = (jobId) => request(`/demo/${jobId}/summary`);

export const postGroundTruth = (jobId, yamlText) =>
  request(`/demo/${jobId}/ground-truth`, {
    method: "POST",
    headers: { "Content-Type": "text/yaml" },
    body: yamlText,
  });

// ---- area editor (zones + floor calibration) -----------------------------------------------------------------------
export const getZones = (storeId) => request(`/demo/zones?store_id=${encodeURIComponent(storeId)}`);
export const saveZones = (body) => request("/demo/zones", json("PUT", body));
export const getCalibration = (storeId) => request(`/demo/calibration?store_id=${encodeURIComponent(storeId)}`);
export const previewCalibration = (body) => request("/demo/calibration/preview", json("POST", body));
// POST /calibration/{store_id}: same validation as tools/calibrate.py
export const saveCalibration = (storeId, body) => request(`/calibration/${encodeURIComponent(storeId)}`, json("POST", body));
export const removeCalibration = (storeId) =>
  request(`/demo/calibration?store_id=${encodeURIComponent(storeId)}`, { method: "DELETE" });

// The store's learned head-width-by-row line (depth); DELETE = "Reset geometry"
export const getGeometry = (storeId) => request(`/demo/geometry?store_id=${encodeURIComponent(storeId)}`);
export const resetGeometry = (storeId) => request(`/demo/geometry?store_id=${encodeURIComponent(storeId)}`, { method: "DELETE" });

// One still picture to draw on. The JPEG stays in browser memory (blob URL); nothing is stored.
export async function getSnapshot({ source, storeId, fileId }) {
  const q = new URLSearchParams({ source, store_id: storeId });
  if (fileId) q.set("file_id", fileId);
  const res = await fetch(`${BASE}/demo/snapshot?${q}`);
  if (!res.ok) {
    let message = `Could not get a picture (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") message = body.detail;
    } catch {
      /* keep default */
    }
    throw new Error(message);
  }
  const width = Number(res.headers.get("X-Frame-Width"));
  const height = Number(res.headers.get("X-Frame-Height"));
  return { url: URL.createObjectURL(await res.blob()), width, height };
}
