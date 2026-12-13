"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Hand-drawn monoline shaker, ported from the brand kit's pour-up-loader
 * demo. Shakes while work is in flight; the liquid level tracks `progress`
 * when one is given, and breathes when it isn't.
 */
type Props = {
  /** 0-100, or null for indeterminate work. */
  progress?: number | null;
  /** Rendered width in px. */
  size?: number;
};

/** Returns [translate, rotate, liquid path, tick opacity] for time t. */
function pose(t: number, p: number, still: boolean) {
  const a = t * Math.PI * 4;
  const m = still ? 0 : Math.min(1, (1 - p) * 8);
  const s = Math.sin(a);
  const y = 215 - 114 * p;
  const amp = Math.min(1, p * 6, (1 - p) * 7);
  const r = (n: number) => +n.toFixed(2);
  const tilt = amp * (8 + 11 * Math.cos(a - 0.7)) * m;
  const w = amp * (12 + 9 * Math.sin(a - 0.8) * m);
  return [
    `${r(18 * s * m)} ${r(-12 * s * m)}`,
    `${r((33 + 10 * Math.sin(a - 0.68) + 3 * Math.sin(a / 2)) * m)} 128 128`,
    `M70 ${r(y + tilt)} C107 ${r(y + tilt + w)} 141 ${r(y - tilt - w)} 186 ${r(y - tilt)} V225H70Z`,
    String(r(m * (0.13 + 0.87 * Math.pow(Math.cos(a), 4)))),
  ] as const;
}

const CUP =
  "M85 109 Q128 117 172 108 C171 135 163 193 160 205 C159 215 101 214 98 206 Q90 157 85 109Z";
const FIZZ =
  "M115 173v7c0 18 26 17 26 0v-15 M120 171v9c0 11 16 11 16 0v-13 M125 169v11c0 4 6 4 6 0v-12";

export default function ShakerLoader({ progress = null, size = 180 }: Props) {
  const uid = useId().replace(/:/g, "");
  const move = useRef<SVGGElement>(null);
  const turn = useRef<SVGGElement>(null);
  const level = useRef<SVGPathElement>(null);
  const ticks = useRef<SVGGElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame = 0;

    const draw = () => {
      const still = reduce.matches;
      const t = (performance.now() - start) / 1000;
      const p =
        progress == null
          ? still
            ? 0.5
            : 0.48 + 0.18 * Math.sin(t * Math.PI)
          : Math.max(0, Math.min(100, progress)) / 100;

      const [xy, angle, d, o] = pose(t, p, still);
      move.current?.setAttribute("transform", `translate(${xy})`);
      turn.current?.setAttribute("transform", `rotate(${angle})`);
      level.current?.setAttribute("d", d);
      ticks.current?.setAttribute("opacity", o);

      if (!still) frame = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      draw();
    };

    draw();
    reduce.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", restart);
    };
  }, [progress]);

  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      style={{ display: "block" }}
    >
      <defs>
        <clipPath id={`cup-${uid}`}>
          <path d={CUP} />
        </clipPath>
        <clipPath id={`wet-${uid}`}>
          <path ref={level} d="M70 215 C107 215 141 215 186 215 V225H70Z" />
        </clipPath>
      </defs>
      <g ref={move} transform="translate(0 0)">
        <g
          ref={turn}
          transform="rotate(26.71 128 128)"
          stroke="#313FE8"
          strokeWidth="5.3"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="#FAF8F0"
        >
          <path d={CUP} />
          <g clipPath={`url(#cup-${uid})`}>
            <path d={FIZZ} strokeWidth="2.9" fill="none" />
            <g clipPath={`url(#wet-${uid})`} stroke="#FAF8F0">
              <path fill="#313FE8" stroke="none" d="M75 90h108v135H75z" />
              <path d={FIZZ} strokeWidth="2.9" fill="none" />
            </g>
          </g>
          <path d="M89 97 Q91 74 110 63 L110 45 C112 36 144 38 146 45 L147 63 Q166 70 168 96Z" />
          <path
            d="M110 45 C113 52 143 52 146 45 M110 63 Q127 70 147 63"
            fill="none"
            strokeWidth="4.6"
          />
          <path d="M88 91 C104 96 155 97 169 91 C177 89 179 107 172 110 C155 116 99 116 84 110 C78 107 80 89 88 91Z" />
          <g ref={ticks} opacity="1" stroke="none" fill="#313FE8">
            <path d="M139 27Q153 15 171 30C173 33 170 36 167 34Q154 25 139 27M147 15Q164 7 177 21Q177 24 173 23Q163 16 147 15M89 214Q96 227 113 228Q113 233 107 232Q90 229 89 214M81 221Q87 235 103 237Q104 243 97 241Q82 236 81 221" />
          </g>
        </g>
      </g>
    </svg>
  );
}
