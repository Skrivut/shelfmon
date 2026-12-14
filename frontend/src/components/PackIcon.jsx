import React from "react";

// Every drawing is 48 by 48 and stands on y=46, so packs line up when placed on a shelf.
// `body` is the outline filled with the product's color; `details` is drawn on top of it.
// `mark` is where the small picture of the contents goes.

const LABEL = "#fffdf7";
const SHADE = "rgba(15, 23, 42, 0.28)";
const SHINE = "rgba(255, 255, 255, 0.3)";
const METAL = "#cbd5e1";
const CAP = "#e2e8f0";

const line = (d, stroke = SHADE, width = 1.5) => <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;

const flame = (x, y) => (
  <>
    <path d={`M${x} ${y - 7}c3 3.5 3 7 0 7s-3-3.5 0-7z`} fill="#fbbf24" />
    {line(`M${x} ${y}v3`, "#475569", 1.2)}
  </>
);

const SHAPES = {
  can: {
    body: "M8 13v28c0 2.8 7.2 5 16 5s16-2.2 16-5V13c0-2.8-7.2-5-16-5S8 10.2 8 13z",
    details: (
      <>
        <path d="M8 13v4c0 2.8 7.2 5 16 5s16-2.2 16-5v-4z" fill={METAL} />
        <path d="M8 38v3c0 2.8 7.2 5 16 5s16-2.2 16-5v-3c0 2.8-7.2 5-16 5S8 40.8 8 38z" fill={METAL} />
        <ellipse cx="24" cy="13" rx="16" ry="5" fill="#f1f5f9" />
        <ellipse cx="24" cy="13" rx="12" ry="3.2" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
        <ellipse cx="24" cy="32" rx="10" ry="8" fill={LABEL} />
      </>
    ),
    mark: [24, 32],
  },
  tin: {
    body: "M13 10h22a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z",
    details: (
      <>
        <path d="M7 18v-2a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v2z" fill={METAL} />
        <path d="M7 41h34a6 6 0 0 1-6 5H13a6 6 0 0 1-6-5z" fill={METAL} />
        {line("M20 14h8", "#64748b", 2.2)}
        <rect x="12" y="22" width="24" height="15" rx="3" fill={LABEL} />
      </>
    ),
    mark: [24, 29.5],
  },
  sachet: {
    body: "M12 4h24v42H12z",
    details: (
      <>
        <path d="M12 4h24v5H12zM12 41h24v5H12z" fill={SHINE} />
        {line("M16 4v5M20 4v5M24 4v5M28 4v5M32 4v5M16 41v5M20 41v5M24 41v5M28 41v5M32 41v5", SHADE, 0.9)}
        <circle cx="24" cy="25" r="9" fill={LABEL} />
      </>
    ),
    mark: [24, 25],
  },
  pouch: {
    body: "M12 5h24l3 36c.3 3-1.5 5-4.5 5h-21c-3 0-4.8-2-4.5-5z",
    details: (
      <>
        <path d="M12 5h24l.4 5H11.6z" fill={SHINE} />
        {line("M11.5 12.5h25", SHADE, 1.2)}
        {line("M10 40c7-4 21-4 28 0", SHADE, 1.2)}
        <circle cx="24" cy="25" r="9" fill={LABEL} />
      </>
    ),
    mark: [24, 25],
  },
  carton: {
    body: "M16 4h16v6l6 9v27H10V19l6-9z",
    details: (
      <>
        <path d="M16 4h16v5H16z" fill={SHINE} />
        {line("M16 10h16M10 19h28", SHADE, 1.2)}
        <rect x="14" y="23" width="20" height="18" rx="2" fill={LABEL} />
      </>
    ),
    mark: [24, 32],
  },
  shot: {
    body: "M16 13h16v7c0 3-2 3-2 6s4 4 4 8v8c0 2.5-1.5 4-4 4H18c-2.5 0-4-1.5-4-4v-8c0-4 4-5 4-8s-2-3-2-6z",
    details: (
      <>
        <rect x="15" y="9" width="18" height="5" rx="1.5" fill="#dc2626" />
        {line("M17 37h14", "#dc2626", 2.4)}
      </>
    ),
  },
  packet: {
    body: "M4 17l3-1.5h34l3 1.5v26l-3 1.5 0 1.5H7l0-1.5L4 43z",
    details: (
      <>
        <path d="M4 17l3-1.5h3v30.5H7l0-1.5L4 43zM44 17l-3-1.5h-3v30.5h3l0-1.5L44 43z" fill={SHINE} />
        {line("M10 16v29M38 16v29", SHADE, 1.2)}
        <ellipse cx="24" cy="31" rx="11.5" ry="10" fill={LABEL} />
      </>
    ),
    mark: [24, 31],
  },
  snack: {
    body: "M10 5h28l-1.5 5c2.5 9 2.5 22 0 31l1.5 5H10l1.5-5c-2.5-9-2.5-22 0-31z",
    details: (
      <>
        {line("M11.5 10h25M11.5 41h25", SHADE, 1.2)}
        {line("M15 14c-1.2 7-1.2 16 0 23", SHINE, 2)}
        <circle cx="24.5" cy="25.5" r="9" fill={LABEL} />
      </>
    ),
    mark: [24.5, 25.5],
  },
  cup: {
    body: "M8 14h32l-4.5 29c-.3 2-1.5 3-3.5 3H16c-2 0-3.2-1-3.5-3z",
    details: (
      <>
        <path d="M9 10h30a2.5 2.5 0 0 1 0 5H9a2.5 2.5 0 0 1 0-5z" fill={CAP} />
        {line("M36 10l5-4", CAP, 3)}
        <ellipse cx="24" cy="29.5" rx="10" ry="9" fill={LABEL} />
      </>
    ),
    mark: [24, 29.5],
  },
  bread: {
    body: "M11 14h26c5 0 7 3 7 6.5 0 2.8-1.5 4.5-3 5.5v16c0 2.5-1.5 4-4 4H11c-2.5 0-4-1.5-4-4V26c-1.5-1-3-2.7-3-5.5C4 17 6 14 11 14z",
    details: (
      <>
        <path d="M12 18h24c3 0 4 1.5 4 3.2 0 1.8-1.5 2.8-3 3.3V40c0 1.3-.7 2-2 2H13c-1.3 0-2-.7-2-2V24.5c-1.5-.5-3-1.5-3-3.3C8 19.5 9 18 12 18z" fill="#fbe3b8" />
        {line("M18 26h.1M29 24h.1M23 32h.1M32 33h.1M17 37h.1", "#d9a866", 2.6)}
      </>
    ),
  },
  sausage: {
    body: "M6 18h36a2 2 0 0 1 2 2v20c0 3.5-2.5 6-6 6H10c-3.5 0-6-2.5-6-6V20a2 2 0 0 1 2-2z",
    fill: LABEL,
    details: (color) => (
      <>
        {line("M10 26c8 3 20 3 28 0M10 35c8 3 20 3 28 0", color, 6.5)}
        {line("M12 25c7 2 17 2 24 0M12 34c7 2 17 2 24 0", SHINE, 1.5)}
      </>
    ),
  },
  bottle: {
    body: "M20 7h8v5c0 3 6 4 6 9v21c0 2.5-1.5 4-4 4H18c-2.5 0-4-1.5-4-4V21c0-5 6-6 6-9z",
    fill: "#bae6fd",
    details: (color) => (
      <>
        <rect x="19" y="2" width="10" height="6" rx="1.5" fill={color} />
        <path d="M14 23h20v14H14z" fill={color} />
        <circle cx="24" cy="30" r="6" fill={LABEL} />
        {line("M14 41h20", "rgba(2, 132, 199, 0.4)", 1.2)}
      </>
    ),
    mark: [24, 30],
    markScale: 0.75,
  },
  jug: {
    body: "M19 7h10v4c6 1 11 4 11 10v21c0 2.5-1.5 4-4 4H12c-2.5 0-4-1.5-4-4V21c0-6 5-9 11-10z",
    fill: "#bae6fd",
    details: (color) => (
      <>
        <rect x="18" y="4" width="12" height="5" rx="1.5" fill={color} />
        {line("M17 11C15 3 33 3 31 11", color, 2)}
        <path d="M8 23h32v14H8z" fill={color} />
        <circle cx="24" cy="30" r="6" fill={LABEL} />
        {line("M8 20h32M8 41h32", "rgba(2, 132, 199, 0.4)", 1.2)}
      </>
    ),
    mark: [24, 30],
    markScale: 0.75,
  },
  sauce: {
    body: "M21 8h6v7c0 3 6 4 6 10v17c0 2.5-1.5 4-4 4H19c-2.5 0-4-1.5-4-4V25c0-6 6-7 6-10z",
    details: (
      <>
        <rect x="20" y="3" width="8" height="6" rx="1.5" fill="#dc2626" />
        {line("M17.5 25c0-3 2-4.5 3.5-6", SHINE, 1.8)}
        <path d="M15 27h18v14H15z" fill={LABEL} />
      </>
    ),
    mark: [24, 34],
    markScale: 0.85,
  },
  pair: {
    body: "M11 12h6v6c0 2.5 5 3.5 5 8v16c0 2.5-1 4-3.5 4h-9C7 46 6 44.5 6 42V26c0-4.5 5-5.5 5-8z",
    details: (
      <>
        <path d="M31 12h6v6c0 2.5 5 3.5 5 8v16c0 2.5-1 4-3.5 4h-9c-2.5 0-3.5-1.5-3.5-4V26c0-4.5 5-5.5 5-8z" fill="#b9cfae" />
        <path d="M10 7h8v6h-8zM30 7h8v6h-8z" fill="#dc2626" />
        <path d="M6 28h16v12H6zM26 28h16v12H26z" fill={LABEL} />
        <path d="M14 30c2 3 2.5 4 2.5 5a2.5 2.5 0 0 1-5 0c0-1 .5-2 2.5-5z" fill="#7c3f1d" />
        <path d="M34 30c2 3 2.5 4 2.5 5a2.5 2.5 0 0 1-5 0c0-1 .5-2 2.5-5z" fill="#7f9c72" />
      </>
    ),
  },
  salt: {
    body: "M12 12h24c3 8 5 18 4 29-.2 3-2 5-5 5H13c-3 0-4.8-2-5-5-1-11 1-21 4-29z",
    fill: "#e2e8f0",
    details: (color, mark) => (
      <>
        <path d="M14 5h20l2 7H12z" fill={color} />
        <path d="M9 20h30c.8 4 1.1 8 1.1 12H7.9C7.9 28 8.2 24 9 20z" fill={color} />
        {line("M18 26h12", LABEL, 3)}
        {mark === "coarse" ? (
          <path d="M13 37h4v4h-4zM20 39h4v4h-4zM26 36h4v4h-4zM32 39h4v4h-4z" fill="#94a3b8" />
        ) : (
          line("M13 38h.1M18 41h.1M22 37h.1M27 41h.1M31 37h.1M35 40h.1", "#94a3b8", 2)
        )}
      </>
    ),
  },
  soap: {
    body: "M6 12h36v19H6z",
    details: (
      <>
        <path d="M6 12h36v5H6z" fill={SHINE} />
        <circle cx="17" cy="24" r="3" fill="none" stroke={LABEL} strokeWidth="1.5" />
        <circle cx="24" cy="21.5" r="2" fill="none" stroke={LABEL} strokeWidth="1.5" />
        <circle cx="30" cy="25" r="2.5" fill="none" stroke={LABEL} strokeWidth="1.5" />
        <rect x="9" y="30" width="30" height="16" rx="8" fill={LABEL} />
        <rect x="14" y="34" width="20" height="8" rx="4" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />
      </>
    ),
  },
  bar: {
    body: "M5 22h38a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V24a2 2 0 0 1 2-2z",
    details: (
      <>
        <path d="M3 24a2 2 0 0 1 2-2h5v24H5a2 2 0 0 1-2-2zM45 24a2 2 0 0 0-2-2h-5v24h5a2 2 0 0 0 2-2z" fill={SHINE} />
        <ellipse cx="24" cy="34" rx="11" ry="8" fill={LABEL} />
      </>
    ),
    mark: [24, 34],
  },
  candles: {
    body: "M8 22h8v24H8zM20 14h8v32h-8zM32 22h8v24h-8z",
    details: (
      <>
        {flame(12, 19)}
        {flame(24, 11)}
        {flame(36, 19)}
        <path d="M6 33h36v8H6z" fill="#b45309" />
        {line("M19 37h10", LABEL, 2)}
      </>
    ),
  },
  batteries: {
    body: "M7 11h14a2 2 0 0 1 2 2v31a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2zM27 11h14a2 2 0 0 1 2 2v31a2 2 0 0 1-2 2H27a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2z",
    details: (
      <>
        <path d="M11 7h6v4h-6zM31 7h6v4h-6z" fill={METAL} />
        <path d="M5 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7H5zM25 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7H25z" fill="#f59e0b" />
        <path d="M15 24l-5 9h3.5l-1 7 5.5-10h-3.5zM35 24l-5 9h3.5l-1 7 5.5-10h-3.5z" fill="#fde68a" />
      </>
    ),
  },
  box: {
    body: "M7 14h34v32H7z",
    details: (
      <>
        <path d="M7 14h34v8H7z" fill={SHINE} />
        <path d="M20 14h8v14l-4-3-4 3z" fill={LABEL} />
        {line("M12 40h8", SHADE, 2)}
      </>
    ),
  },
};

// Small pictures of what's inside, centered on 0,0 and about 14 wide.
const MARKS = {
  steak: (
    <>
      <path d="M-6-2c1-4 6-5 9.5-3S7 1 5 3.5-1 6-4 4.5-7 1-6-2z" fill="#b91c1c" />
      <circle cx="-2" cy="-.5" r="1.8" fill="#fff" />
      {line("M2-2c1.5 1 1.5 2.5.5 4", "#fecaca", 1.2)}
    </>
  ),
  loaf: (
    <>
      <rect x="-7" y="-4" width="11" height="8.5" rx="2" fill="#e08a7a" />
      <rect x="3" y="-4" width="4" height="8.5" rx="1.8" fill="#f4b5a8" />
      {line("M-3-4v8.5M0-4v8.5", "#b4574a", 1)}
    </>
  ),
  fish: (
    <>
      <path d="M-7 0c3-5 8-5 10.5-.8L7-3.5v7L3.5.8C1 5-4 5-7 0z" fill="#475569" />
      <circle cx="-3.5" cy="-.8" r=".9" fill="#fff" />
    </>
  ),
  drop: <path d="M0-6c3.5 4.5 4.5 6 4.5 8a4.5 4.5 0 0 1-9 0c0-2 1-3.5 4.5-8z" fill="currentColor" />,
  glass: (
    <>
      <path d="M-4.5-6h9L3.5 6h-7z" fill="#bae6fd" />
      <path d="M-4.2-2.5h8.4L3.5 6h-7z" fill="#fff" stroke="#7dd3fc" strokeWidth=".8" />
    </>
  ),
  cup: (
    <>
      <path d="M-5-1h8v3.5A3.5 3.5 0 0 1-.5 6h-1A3.5 3.5 0 0 1-5 2.5z" fill="currentColor" />
      {line("M3 .5h1.2a1.6 1.6 0 0 1 0 3.2H3", "currentColor", 1.3)}
      {line("M-2.8-3c-1-1.2 1-1.8 0-3M.8-3c-1-1.2 1-1.8 0-3", "currentColor", 1.1)}
    </>
  ),
  noodles: (
    <>
      {line("M-4.5-.5c0-4 3-4 3 0M-1.5-.5c0-4 3-4 3 0M1.5-.5c0-4 3-4 3 0", "#eab308", 1.5)}
      <path d="M-7 0H7c0 4-3 6-5 6h-4c-2 0-5-2-5-6z" fill="currentColor" />
      {line("M2-2l5-5", "#78350f", 1.2)}
    </>
  ),
  crackers: (
    <>
      <circle cx="-2" cy="-1.5" r="4.5" fill="#e0a24a" />
      <circle cx="3" cy="2.5" r="4" fill="#f0c069" stroke="#b9771f" strokeWidth=".7" />
      {line("M-3.5-3h.1M-1-3.5h.1M-3.5 0h.1M2 1.5h.1M4.5 2h.1M3 4.3h.1", "#8a5313", 1.2)}
    </>
  ),
  dots: line("M-4-2h.1M0-4.5h.1M4-2h.1M-2 1.5h.1M2.5 1.5h.1M0 5h.1", "currentColor", 2.6),
  bubbles: (
    <g fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="-3.5" cy="1.5" r="3.5" />
      <circle cx="3.5" cy="2.5" r="2.5" />
      <circle cx="1.5" cy="-3.5" r="2" />
    </g>
  ),
};

/** A drawing of the kind of pack a product comes in. `pack` comes from packFor(). It's decoration, so the name must be shown too. */
export default function PackIcon({ pack, size = 48, className = "" }) {
  const { body, fill, details, mark: spot, markScale = 1 } = SHAPES[pack.shape];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={`shrink-0 ${className}`} style={{ color: pack.color }}>
      <path d={body} fill={fill || pack.color} stroke="var(--pack-edge)" />
      {typeof details === "function" ? details(pack.color, pack.mark) : details}
      {spot && pack.mark && <g transform={`translate(${spot[0]} ${spot[1]}) scale(${markScale})`}>{MARKS[pack.mark]}</g>}
    </svg>
  );
}

/** A pack that got smaller, standing inside a dashed outline of its old size. `ratio` is new size / old size. */
export function ShrunkPack({ pack, ratio, size = 120 }) {
  return (
    <div aria-hidden="true" className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 48 48" className="absolute inset-0">
        <path d={SHAPES[pack.shape].body} fill="none" stroke="rgb(var(--small))" strokeWidth={60 / size} strokeDasharray={`${240 / size} ${150 / size}`} />
      </svg>
      {/* Scaled from where the pack touches the shelf (46 of 48), so both stand on the same line. */}
      <div className="absolute inset-0" style={{ transform: `scale(${ratio})`, transformOrigin: "50% 95.83%" }}>
        <PackIcon pack={pack} size={size} />
      </div>
    </div>
  );
}
