"use client";

import { useEffect, useState } from "react";

const STATUS = [
  "Reading atlantapd.org…",
  "Reading atlantaga.gov…",
  "Reading dor.georgia.gov…",
  "Reading the requirements…",
  "Matching every line to a source quote…",
  "Itemizing your requirements…",
];

export default function PrintingCheck() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1400);
    return () => clearInterval(id);
  }, []);

  const rows = Math.min(6, 1 + Math.floor(tick * 0.9));
  const status = STATUS[Math.min(tick, STATUS.length - 1)];

  return (
    <div>
      <h1 className="pu-title">Checking the sources</h1>
      <p className="pu-mono mt-3 flex items-center gap-2.5 text-[0.875rem] text-slate">
        <span
          aria-hidden
          className="pu-pulse inline-block h-2 w-2 shrink-0 bg-cobalt"
        />
        <span role="status">{status}</span>
      </p>
      <p className="pu-support mt-2">
        A first check takes about a minute. Every line is matched to a quote on
        the source page.
      </p>

      <ol className="mt-10" aria-hidden>
        {Array.from({ length: rows }).map((_, i) => (
          <li
            key={i}
            className="pu-rise border-t border-rule/50 py-7 last:border-b last:border-rule/50"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex gap-4">
              <div className="pu-mono text-[0.875rem] text-slate">
                {String(i + 1).padStart(2, "0")}
              </div>
              <div className="flex-1 space-y-3">
                <div
                  className="h-5 bg-ink/10"
                  style={{ width: `${55 + ((i * 13) % 35)}%` }}
                />
                <div className="h-3 w-full bg-ink/6" />
                <div className="h-3 w-4/5 bg-ink/6" />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
