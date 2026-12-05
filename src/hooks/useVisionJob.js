import { useCallback, useEffect, useRef, useState } from "react";
import { getActiveJob, getJobState, listFiles, startJob, stopJob, toVisionStore, uploadFile } from "../api/vision.js";

const POLL_MS = 1000; // while a job runs
const ATTACH_POLL_MS = 2000; // looking for a job that is already running (e.g. started in another tab)

// Queue source for the Dashboard: attaches to whatever queue-vision job is running, and can start/stop one from
// the live camera, an uploaded video or an uploaded image. Vision-side errors never break the page: the Dashboard
// still shows the wait time without it.
// `visionStore` overrides the default queue-vision config name (STORE-001 -> store_001).
const EVAL_CYCLE_SECONDS = 2;

export default function useVisionJob(storeId, visionStore = null) {
  const [source, setSource] = useState("webcam"); // "webcam" | "video" | "image"
  // video only: one preset for testing = as fast as possible + 2 s grouping cycle + geometry frozen (identical repeated runs)
  const [evaluation, setEvaluation] = useState(false);
  const [loop, setLoop] = useState(false); // video only: play a short clip again and again until Stop
  const [files, setFiles] = useState(null); // every upload: { file_id, kind: "video" | "image", ... }
  const [fileId, setFileId] = useState("");
  const [disabled, setDisabled] = useState(false); // vision server answered 403: dev_mode is off
  const [unreachable, setUnreachable] = useState(false); // vision server did not answer
  const [error, setError] = useState(null); // last action error (start / upload / stop)
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null); // latest /state of that job

  const running = job?.status === "running" || (jobId !== null && job === null);
  const finished = job !== null && job.status !== "running";
  const visibleFiles = source === "webcam" ? [] : (files ?? []).filter((f) => f.kind === source);

  const startedHere = useRef(null);
  const runningRef = useRef(null);
  runningRef.current = running ? jobId : null;

  const refreshFiles = useCallback(
    () =>
      listFiles()
        .then((list) => {
          setFiles(list);
          return list;
        })
        .catch(() => []),
    []
  );
  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  // Keep the selected file valid for the chosen kind (the newest upload comes first).
  useEffect(() => {
    if (source === "webcam" || files === null) return;
    if (!visibleFiles.some((f) => f.file_id === fileId)) setFileId(visibleFiles[0]?.file_id ?? "");
  }, [source, files]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll the job we know about; otherwise (or once it finished) look for a running one to attach to.
  useEffect(() => {
    let active = true;
    const ok = () => {
      setDisabled(false);
      setUnreachable(false);
    };
    const fail = (e) => {
      if (e.status === 403) setDisabled(true);
      else setUnreachable(true);
    };
    const attach = () =>
      getActiveJob().then((r) => {
        if (!active) return;
        ok();
        if (r.job && r.job.job_id !== jobId) {
          setJobId(r.job.job_id);
          setJob(r.job);
        }
      });
    const tick = () => {
      const work = jobId && !finished ? getJobState(jobId).then((s) => active && (ok(), setJob(s))) : attach();
      work.catch((e) => active && fail(e));
    };
    tick();
    const id = setInterval(tick, jobId && !finished ? POLL_MS : ATTACH_POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [jobId, finished]);

  // Leaving the page must not leave a job we started (especially the webcam) running.
  useEffect(
    () => () => {
      if (runningRef.current && runningRef.current === startedHere.current) stopJob(runningRef.current).catch(() => {});
    },
    []
  );

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const { file_id } = await uploadFile(file);
      const list = await refreshFiles();
      const uploaded = list.find((f) => f.file_id === file_id);
      if (uploaded) setSource(uploaded.kind); // the picker follows what was just uploaded
      setFileId(file_id);
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  };

  const start = async () => {
    setError(null);
    try {
      const body = {
        source: source === "webcam" ? "webcam" : "file",
        store_id: visionStore || toVisionStore(storeId),
        realtime: source === "video" && !evaluation,
        loop: source === "video" && loop,
        ...(source === "video" && evaluation ? { eval_cycle_seconds: EVAL_CYCLE_SECONDS, freeze_geometry: true } : {}),
      };
      if (source !== "webcam") body.file_id = fileId;
      const { job_id } = await startJob(body);
      startedHere.current = job_id;
      setJob(null);
      setJobId(job_id);
    } catch (e) {
      setError(e.message);
    }
  };

  const stop = () => {
    if (!jobId) return;
    stopJob(jobId)
      .then(setJob)
      .catch((e) => setError(e.message));
  };

  return {
    source, setSource, evaluation, setEvaluation, loop, setLoop, files, visibleFiles, fileId, setFileId,
    disabled, unreachable, error, uploading, upload, start, stop,
    jobId, job, running,
    canStart: !running && !disabled && !unreachable && (source === "webcam" || Boolean(fileId)),
  };
}
