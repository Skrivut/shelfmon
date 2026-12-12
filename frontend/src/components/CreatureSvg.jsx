import React, { useId } from "react";

/**
 * Procedural Skannerz-inspired SVG creature renderer driven by backend DNA parameters.
 */
const MOUTHS = {
  happy: "M48,72 Q60,80 72,72",
  angry: "M48,78 Q60,68 72,78",
  sad: "M50,77 Q60,71 70,77",
  neutral: "M50,74 L70,74",
};

export default function CreatureSvg({ dna, size = 96, mood = "happy" }) {
  const auraId = `aura-${useId().replace(/:/g, "")}`;
  const safe = dna || {
    bodyShape: "orb",
    eyeStyle: "cute",
    primaryColor: "#10b981",
    accentColor: "#38bdf8",
    auraColor: "#6ee7b7",
    horns: 2,
    mutantGlitch: false,
  };

  const renderBody = () => {
    switch (safe.bodyShape) {
      case "spiky":
        return (
          <polygon
            points="60,16 74,34 98,32 86,54 102,74 78,82 72,102 60,90 48,102 42,82 18,74 34,54 22,32 46,34"
            fill={safe.primaryColor}
            stroke={safe.accentColor}
            strokeWidth="3"
          />
        );
      case "diamond":
        return (
          <polygon
            points="60,18 98,58 60,100 22,58"
            fill={safe.primaryColor}
            stroke={safe.accentColor}
            strokeWidth="3.5"
          />
        );
      case "hex":
        return (
          <polygon
            points="60,18 94,38 94,78 60,98 26,78 26,38"
            fill={safe.primaryColor}
            stroke={safe.accentColor}
            strokeWidth="3.5"
          />
        );
      case "shield":
        return (
          <path
            d="M28,26 Q60,16 92,26 L90,68 Q60,104 30,68 Z"
            fill={safe.primaryColor}
            stroke={safe.accentColor}
            strokeWidth="3.5"
          />
        );
      default:
        return (
          <circle
            cx="60"
            cy="60"
            r="36"
            fill={safe.primaryColor}
            stroke={safe.accentColor}
            strokeWidth="3.5"
          />
        );
    }
  };

  const renderHorns = () => {
    if (safe.horns === 1) {
      return <polygon points="60,6 52,24 68,24" fill={safe.accentColor} />;
    }
    if (safe.horns === 3) {
      return (
        <>
          <polygon points="40,12 34,30 48,26" fill={safe.accentColor} />
          <polygon points="60,6 54,24 66,24" fill={safe.accentColor} />
          <polygon points="80,12 72,26 86,30" fill={safe.accentColor} />
        </>
      );
    }
    return (
      <>
        <polygon points="40,12 34,30 48,28" fill={safe.accentColor} />
        <polygon points="80,12 72,28 86,30" fill={safe.accentColor} />
      </>
    );
  };

  const renderEyes = () => {
    if (safe.eyeStyle === "visor") {
      return (
        <g>
          <rect x="38" y="48" width="44" height="14" rx="7" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
          <rect x="44" y="53" width="14" height="4" rx="2" fill={safe.auraColor} />
          <rect x="64" y="53" width="12" height="4" rx="2" fill={safe.auraColor} />
        </g>
      );
    }
    if (safe.eyeStyle === "fierce") {
      return (
        <g>
          <polygon points="40,48 54,54 42,60" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />
          <polygon points="80,48 66,54 78,60" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />
        </g>
      );
    }
    if (safe.eyeStyle === "cyber") {
      return (
        <g>
          <circle cx="46" cy="54" r="7" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="74" cy="54" r="7" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="46" cy="54" r="3" fill="#38bdf8" />
          <circle cx="74" cy="54" r="3" fill="#38bdf8" />
        </g>
      );
    }
    return (
      <g>
        <circle cx="46" cy="54" r="6.5" fill="#0f172a" />
        <circle cx="74" cy="54" r="6.5" fill="#0f172a" />
        <circle cx="48" cy="52" r="2.2" fill="#ffffff" />
        <circle cx="76" cy="52" r="2.2" fill="#ffffff" />
      </g>
    );
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="shrink-0 drop-shadow-md"
      aria-label="ShelfMon procedural creature"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={safe.auraColor} stopOpacity="0.45" />
          <stop offset="100%" stopColor={safe.auraColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="60" cy="60" r="54" fill={`url(#${auraId})`} />

      {safe.mutantGlitch && (
        <g opacity="0.55">
          <rect x="14" y="42" width="22" height="4" rx="2" fill="#c084fc" />
          <rect x="84" y="68" width="24" height="4" rx="2" fill="#f472b6" />
          <rect x="20" y="84" width="16" height="3" rx="1.5" fill="#22d3ee" />
        </g>
      )}

      {renderHorns()}
      {renderBody()}
      {renderEyes()}

      {mood === "angry" && (
        <path d="M37,42 L53,48 M83,42 L67,48" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
      )}
      {mood === "sad" && (
        <path d="M38,46 L52,41 M82,46 L68,41" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
      )}

      <path
        d={MOUTHS[mood]}
        fill="none"
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
