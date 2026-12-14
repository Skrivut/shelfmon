import React from "react";

/** A price tag with a check, hanging from a shelf. Keep public/logo.svg (the browser tab icon) the same. */
export default function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect x="1" y="3" width="34" height="6" rx="2" fill="rgb(var(--logo-shelf))" />
      <path d="M6 11h24v17a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="#10b981" />
      <path d="M12 21.5l4.5 4.5 8-9" fill="none" stroke="#020617" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
