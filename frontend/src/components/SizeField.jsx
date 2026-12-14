import React, { useEffect, useState } from "react";
import { fieldStyle } from "./Field";

const UNITS = { g: "g (grams)", kg: "kg (kilos)", mL: "mL", L: "L (liters)", oz: "oz (ounces)" };
const OTHER = "other"; // for batteries (AA) and candles (#18)

const unitFor = (text) => Object.keys(UNITS).find((unit) => unit.toLowerCase() === text.toLowerCase());

function split(size) {
  const match = /^(\d+(?:\.\d+)?)\s*(kg|g|ml|l|oz)$/i.exec(size.trim());
  if (match) return { text: match[1], unit: unitFor(match[2]) };
  return { text: size, unit: size.trim() ? OTHER : "g" };
}

function join({ text, unit }) {
  if (unit === OTHER) return text.trim();
  const number = text.replace(/\.$/, "");
  return number ? `${number}${unit}` : "";
}

/** A pack size as a number and a unit. `value` and `onChange` use one text, such as "150g", or "" when it's blank. */
export default function SizeField({ id, label = "Pack size", value, onChange, error }) {
  const [parts, setParts] = useState(() => split(value));

  // The size also changes when a product is chosen. A blank size keeps the unit that was picked.
  useEffect(() => {
    setParts((now) => (join(now) === value.trim() ? now : split(value)));
  }, [value]);

  const change = (next) => {
    setParts(next);
    onChange(join(next));
  };
  const type = (text) => {
    if (parts.unit === OTHER) {
      change({ ...parts, text });
      return;
    }
    // A pasted "150g" sets the unit too. Typed letters don't, or "3ml" would lose its "m" and turn into 3 L.
    const whole = split(text);
    if (text.length - parts.text.length > 1 && whole.unit !== OTHER) {
      change(whole);
      return;
    }
    const [first, ...rest] = text.replace(/[^\d.]/g, "").split(".");
    change({ ...parts, text: rest.length ? `${first}.${rest.join("")}` : first });
  };
  const pick = (unit) => {
    const number = /^\d+(\.\d+)?$/.test(parts.text.trim());
    change({ unit, text: unit === OTHER || number ? parts.text : "" });
  };

  const other = parts.unit === OTHER;
  const hint = other ? "Copy it from the pack, like AA or #18." : "";
  const border = error ? "border-bad" : "border-edge";
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-soft">{label}</label>
      <div className="grid grid-cols-2 gap-3">
        <input
          id={id}
          value={parts.text}
          onChange={(e) => type(e.target.value)}
          inputMode={other ? "text" : "decimal"}
          placeholder={other ? "AA" : "150"}
          maxLength={other ? 20 : 9}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`${fieldStyle} ${border} min-w-0`}
        />
        <select aria-label="Unit" value={parts.unit} onChange={(e) => pick(e.target.value)} className={`${fieldStyle} ${border} min-w-0`}>
          {Object.entries(UNITS).map(([unit, name]) => <option key={unit} value={unit}>{name}</option>)}
          <option value={OTHER}>Other</option>
        </select>
      </div>
      {(error || hint) && <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "text-bad" : "text-muted"}`}>{error || hint}</p>}
    </div>
  );
}
