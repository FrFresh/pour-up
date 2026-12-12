"use client";

import { useState } from "react";
import type { Intake } from "@/lib/types";

export default function NpuLetter({
  intake,
  letter,
  onChange,
  onBack,
}: {
  intake: Intake;
  letter: string;
  onChange: (next: string) => void;
  onBack: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    const slug =
      intake.businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "business";
    const blob = new Blob([letter], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-npu-letter.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="pu-action text-ink underline underline-offset-4"
      >
        ← Back to my requirements
      </button>

      <div className="mt-8">
        <h1 className="pu-title">Letter to your NPU</h1>
        <p className="pu-support mt-2">
          Edit anything. Bracketed fields are yours to fill in. You still need
          to send it.
        </p>
      </div>

      <article className="pu-panel mt-6 px-5 py-6 md:px-8 md:py-8">
        <header className="border-b border-rule/50 pb-5">
          <p className="pu-label">{intake.businessName}</p>
          <p className="pu-mono mt-1 text-[0.875rem] text-slate">
            {intake.address}
          </p>
        </header>

        <label htmlFor="letter" className="sr-only">
          Letter to your Neighborhood Planning Unit
        </label>
        <textarea
          id="letter"
          value={letter}
          onChange={(e) => onChange(e.target.value)}
          spellCheck
          className="mt-6 min-h-[30rem] w-full resize-y border-0 bg-transparent p-0 text-[1rem] leading-7 text-ink focus:outline-none"
        />
      </article>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={copy}
          className="pu-button pu-button-secondary pu-action"
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          onClick={download}
          className="pu-button pu-button-secondary pu-action"
        >
          Download .txt
        </button>
      </div>
    </div>
  );
}
