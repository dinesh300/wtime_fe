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
