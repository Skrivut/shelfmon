import React, { useState } from "react";
import Field, { fieldStyle } from "./Field";

const OTHER = "other";
const tidy = (text) => text.trim().replace(/\s+/g, " ");
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** "Metro" and "Colon" become "Metro Colon". Empty until both are filled in. */
export function storeName(name, location, stores) {
  // People write 7-Eleven in many ways, and each would count as a different store.
  const shop = tidy(name).replace(/^(7|seven)[\s/-]*(11|eleven)\b/i, "7-Eleven");
  const place = tidy(location);
  if (shop.length < 2 || place.length < 2) return "";
  const full = shop.toLowerCase().endsWith(` ${place.toLowerCase()}`) ? shop : `${shop} ${place}`;
  // The name may already include the branch, such as "SM City Cebu" with "Cebu City".
  return stores.find((store) => same(store, full) || same(store, shop)) || full;
}

/** A list of known stores, with boxes for a store that isn't listed. */
export default function StorePicker({ stores, value, onChange, error, hint }) {
  const [other, setOther] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");

  // The store this phone used last may not be on the list yet.
  const listed = stores.find((store) => same(store, value));
  const options = value && !listed && !other ? [value, ...stores] : stores;

  const pick = (choice) => {
    setOther(choice === OTHER);
    onChange(choice === OTHER ? storeName(name, location, stores) : choice);
  };
  const type = (nextName, nextLocation) => {
    setName(nextName);
    setLocation(nextLocation);
    onChange(storeName(nextName, nextLocation, stores));
  };

  const note = (!other && error) || hint;
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="store" className="text-sm font-semibold text-slate-300">Store</label>
        <select
          id="store"
          value={other ? OTHER : listed || value}
          onChange={(e) => pick(e.target.value)}
          aria-invalid={Boolean(error) && !other}
          aria-describedby={note ? "store-note" : undefined}
          className={`${fieldStyle} ${error && !other ? "border-rose-400" : "border-slate-700"}`}
        >
          <option value="" disabled>Choose a store</option>
          {options.map((store) => <option key={store} value={store}>{store}</option>)}
          <option value={OTHER}>Another store…</option>
        </select>
        {note && <p id="store-note" className={`mt-1 text-sm ${error && !other ? "text-rose-300" : "text-slate-400"}`}>{note}</p>}
      </div>
      {other && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="store-name"
            label="Store name"
            placeholder="Metro"
            maxLength={39}
            value={name}
            onChange={(e) => type(e.target.value, location)}
            error={error && tidy(name).length < 2 ? "Enter the store's name." : undefined}
          />
          <Field
            id="store-location"
            label="Branch or street"
            placeholder="Colon"
            maxLength={39}
            value={location}
            onChange={(e) => type(name, e.target.value)}
            error={error && tidy(location).length < 2 ? "Enter the branch or street." : undefined}
          />
        </div>
      )}
    </div>
  );
}
