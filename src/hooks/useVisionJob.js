import { useCallback, useEffect, useRef, useState } from "react";
import { getActiveJob, getJobState, listFiles, startJob, stopJob, toVisionStore, uploadFile } from "../api/vision.js";

const POLL_MS = 1000; // while a job runs
const ATTACH_POLL_MS = 2000; // looking for a job started elsewhere (e.g. the Vision demo page)

// Queue source for the Dashboard: attaches to whatever queue-vision job is running, and can start/stop one.
// vision-side errors never break the page: the Dashboard still shows the wait time without it.
export default function useVisionJob(storeId) {
  const [source, setSource] = useState("webcam"); // "webcam" | "file"
  const [realtime, setRealtime] = useState(true);
  const [files, setFiles] = useState(null);
  const [fileId, setFileId] = useState("");
  const [disabled, setDisabled] = useState(false); // vision server answered 403: dev_mode is off
  const [unreachable, setUnreachable] = useState(false); // vision server did not answer
  const [error, setError] = useState(null); // last action error (start / upload / stop)
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null); // latest /state of that job

  const running = job?.status === "running" || (jobId !== null && job === null);
  const finished = job !== null && job.status !== "running";

  const startedHere = useRef(null);
  const runningRef = useRef(null);
  runningRef.current = running ? jobId : null;

  const refreshFiles = useCallback(
    () =>
      listFiles()
        .then((list) => {
          setFiles(list);
          setFileId((cur) => cur || list[0]?.file_id || "");
        })
        .catch(() => {}),
    []
  );
  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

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

  // Leaving the page must not leave a webcam we started running.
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
      await refreshFiles();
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
      const body = { source, store_id: toVisionStore(storeId), realtime: source === "file" && realtime };
      if (source === "file") body.file_id = fileId;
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
    source, setSource, realtime, setRealtime, files, fileId, setFileId,
    disabled, unreachable, error, uploading, upload, start, stop,
    jobId, job, running,
    canStart: !running && !disabled && !unreachable && (source === "webcam" || Boolean(fileId)),
  };
}
