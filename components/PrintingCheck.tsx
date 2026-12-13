"use client";

import { useEffect, useState } from "react";
import ShakerLoader from "./ShakerLoader";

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

  const status = STATUS[Math.min(tick, STATUS.length - 1)];

  return (
    <div className="flex flex-col items-center py-10 text-center">
      <ShakerLoader size={200} />

      <h1 className="pu-title mt-8">Checking the sources</h1>

      <p className="pu-mono mt-4 text-[0.875rem] text-slate">
        <span role="status">{status}</span>
      </p>

      <p className="pu-support mt-3 max-w-[30rem]">
        A first check takes about a minute. Every line is matched to a quote on
        the source page.
      </p>
    </div>
  );
}
