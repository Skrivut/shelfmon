import React, { useEffect, useState } from "react";
import { api } from "../api";
import { packFor } from "../lib/packs";
import Field, { fieldStyle } from "./Field";
import PackIcon from "./PackIcon";
import { focusRing } from "./ui";

const OTHER = "Other";

/**
 * For a scanned product we don't have: match it to one in the list, or add it as a new one.
 * `act` saves something and says if it worked. It shows its own errors.
 */
export default function AddProduct({ scan, products, busy, act, onApproveOnly, onCancel, buttons }) {
  const [name, setName] = useState(scan.product_name);
  const [size, setSize] = useState(scan.size);
  const [category, setCategory] = useState("");
  const [errors, setErrors] = useState({});
  const [close, setClose] = useState([]);

  // Looks again when the name is corrected, because a better name can find a better match.
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.suggestProducts(name).then((ids) => current && setClose(ids.slice(0, 3)), () => current && setClose([]));
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name]);

  const matches = close.map((id) => products?.find((p) => p.id === id)).filter(Boolean);
  const categories = [...new Set((products || []).map((p) => p.category))].filter((c) => c !== OTHER).sort();

  const submit = (event) => {
    event.preventDefault();
    const found = {};
    if (name.trim().length < 2) found.name = "Enter the product's name.";
    if (!size.trim()) found.size = "Enter the size, like 60g.";
    if (!category) found.category = "Choose a category.";
    setErrors(found);
    if (Object.keys(found).length) return;
    act(() => api.addProduct(scan.id, { name: name.trim(), size: size.trim(), category }), "add");
  };

  const id = (field) => `${field}-${scan.id}`;
  return (
    <div className="mt-4 border-t border-line pt-4">
      {matches.length > 0 && (
        <>
          <h3 className="font-semibold text-ink">Is it one of these?</h3>
          <ul className="mb-5 mt-1 divide-y divide-line">
            {matches.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <PackIcon pack={packFor(p)} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug text-ink">{p.name}</span>
                  <span className="block text-sm text-muted">{[p.category, p.sm?.size || p.size].filter(Boolean).join(", ")}</span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Match to ${p.name} ${p.sm?.size || p.size}`}
                  onClick={() => act(() => api.matchScan(scan.id, p.id), "match")}
                  className={`min-h-[44px] shrink-0 rounded-lg px-3 font-semibold text-good hover:bg-raised disabled:opacity-50 ${focusRing}`}
                >
                  Match
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <form onSubmit={submit} noValidate>
        <h3 className="font-semibold text-ink">{matches.length ? "If not, add it as a new product" : "Add it as a new product"}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">Fix any spelling first. Everyone will see this.</p>
        <div className="mt-3 space-y-4">
          <Field id={id("name")} label="Product name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
          <Field id={id("size")} label="Pack size" placeholder="60g" maxLength={20} value={size} onChange={(e) => setSize(e.target.value)} error={errors.size} />
          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <label htmlFor={id("category")} className="text-sm font-semibold text-soft">Category</label>
              <select
                id={id("category")}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-invalid={Boolean(errors.category)}
                aria-describedby={errors.category ? id("category-note") : undefined}
                className={`${fieldStyle} ${errors.category ? "border-bad" : "border-edge"}`}
              >
                <option value="">Choose one</option>
                {categories.map((c) => <option key={c}>{c}</option>)}
                <option value={OTHER}>Other</option>
              </select>
            </div>
            <PackIcon pack={packFor({ name, category, size })} size={48} />
          </div>
          {errors.category && <p id={id("category-note")} className="!mt-1 text-sm text-bad">{errors.category}</p>}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button type="submit" disabled={busy} className={buttons.yes}>Add and approve</button>
          <button type="button" disabled={busy} onClick={onCancel} className={buttons.no}>Cancel</button>
        </div>
      </form>
      <button type="button" disabled={busy} onClick={onApproveOnly} className={`mt-2 min-h-[44px] w-full rounded-lg font-semibold text-soft underline underline-offset-4 hover:text-ink disabled:opacity-50 ${focusRing}`}>
        Approve without adding it to the list
      </button>
    </div>
  );
}
