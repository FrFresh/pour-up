"use client";

import { useEffect, useState } from "react";
import ShakerLoader from "./ShakerLoader";

/** Only used before the first real event arrives from the server. */
const WARMUP = [
  "Reading atlantapd.org…",
  "Reading atlantaga.gov…",
  "Reading dor.georgia.gov…",
];

export default function PrintingCheck({
  progress,
  label,
}: {
  progress: number;
  label: string | null;
}) {
  const [tick, setTick] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (label) return;
    const id = setInterval(() => setTick((t) => t + 1), 1400);
    return () => clearInterval(id);
  }, [label]);

  /*
   * The model can take over a minute to read the retrieved pages before it
   * writes anything, so the bar legitimately holds at one value. A clock
   * shows the run is alive without inventing progress it has not made.
   */
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  const status = label ?? WARMUP[Math.min(tick, WARMUP.length - 1)];

  return (
    <div className="flex flex-col items-center py-10 text-center">
      <ShakerLoader size={200} progress={progress} />

      <h1 className="pu-title mt-8">Checking the sources</h1>

      <p className="pu-mono mt-4 text-[0.875rem] text-slate">
        <span role="status">{status}</span>
        {elapsed > 3 ? (
          <span className="text-slate/70"> · {elapsed}s</span>
        ) : null}
      </p>

      <div
        className="mt-5 h-1 w-full max-w-[22rem] bg-rule/30"
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Checking the sources"
      >
        <div
          className="h-full bg-cobalt transition-[width] duration-500 ease-out"
          style={{ width: `${Math.max(2, Math.min(100, progress))}%` }}
        />
      </div>

      <p className="pu-support mt-3 max-w-[30rem]">
        A first check takes about two minutes. Every line is matched to a quote
        on the source page.
      </p>
    </div>
  );
}
