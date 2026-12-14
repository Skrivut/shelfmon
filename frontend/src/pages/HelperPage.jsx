import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Send } from "lucide-react";
import { api } from "../api";
import { focusRing } from "../components/ui";
import PackIcon from "../components/PackIcon";
import { useCatalog } from "../lib/catalog";
import { packFor } from "../lib/packs";
import { peso } from "../lib/prices";

const START = [
  "How much is Argentina corned beef 150g?",
  "Is ₱42 okay for Argentina corned beef 150g?",
  "What's the cheapest corned beef?",
  "Which packs got smaller?",
];

// Kept while the app is open, so opening a product and going back doesn't lose the answers.
let saved = [];

function Examples({ items, onAsk, disabled }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {items.map((text) => (
        <li key={text}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAsk(text)}
            className={`min-h-[44px] rounded-xl border border-edge px-4 py-2 text-left text-sm font-semibold text-ink hover:border-muted disabled:opacity-50 ${focusRing}`}
          >
            {text}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** In a "cheapest" answer, the price per 100g or mL is shown because that's what the list is sorted by. */
function ProductLink({ product, perUnit }) {
  const { sm, srp, shopper, per_100: unit } = product;
  const byUnit = perUnit && unit;
  const price = byUnit ? unit.price : srp ?? sm?.price_each ?? (shopper && shopper.price / shopper.pieces);
  const label = byUnit ? `per 100${unit.unit === "g" ? "g" : "mL"}` : srp !== null ? "DTI price" : sm ? "SM price" : "From a shopper";
  return (
    <li>
      <Link to={`/app/product/${product.id}`} className={`flex min-h-[60px] items-center gap-3 rounded-lg py-2 hover:bg-raised ${focusRing}`}>
        <PackIcon pack={packFor(product)} size={36} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-semibold leading-snug text-ink">{product.name}</span>
          <span className="block text-sm text-muted">{[product.category, product.size || sm?.size].filter(Boolean).join(", ")}</span>
        </span>
        {price != null && (
          <span className="shrink-0 text-right">
            <span className="block font-bold tabular-nums text-ink">{peso(price)}</span>
            <span className="block text-sm text-muted">{label}</span>
          </span>
        )}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}

function Answer({ answer, products, onAsk, busy, latest }) {
  const shown = answer.products.map((id) => products?.find((p) => p.id === id)).filter(Boolean);
  return (
    <div className="mt-3 rounded-2xl border border-line bg-card p-5">
      <p className="leading-relaxed text-ink">{answer.text}</p>
      {shown.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">{shown.map((p) => <ProductLink key={p.id} product={p} perUnit={answer.topic === "cheapest"} />)}</ul>}
      {answer.link && (
        <Link to={answer.link.to} className={`mt-2 inline-flex min-h-[44px] items-center rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`}>
          {answer.link.label}
        </Link>
      )}
      {latest && answer.examples.length > 0 && <Examples items={answer.examples} onAsk={onAsk} disabled={busy} />}
      {!answer.sure && <p className="mt-3 text-sm text-muted">Not what you meant? Try asking it another way.</p>}
    </div>
  );
}

export default function HelperPage() {
  const { products } = useCatalog();
  const [turns, setTurns] = useState(saved);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const lastRef = useRef(null);
  const asked = useRef(0);

  useEffect(() => {
    saved = turns;
    if (turns.length > 0 && asked.current) lastRef.current?.scrollIntoView({ block: "start" });
  }, [turns]);

  const ask = async (question) => {
    const clean = question.trim();
    if (!clean || busy) return;
    const id = Date.now();
    asked.current = id;
    const finish = (change) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...change } : t)));
    setBusy(true);
    setText("");
    setTurns((all) => [...all, { id, question: clean }]);
    try {
      finish({ answer: await api.askHelper(clean) });
    } catch {
      finish({ failed: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Shopping helper</h1>
      <p className="mt-3 leading-relaxed text-soft">
        Ask about a price, a cheaper option or how ShelfMon works. Answers come from our price list, so it may not know everything.
      </p>
      {turns.length === 0 && <Examples items={START} onAsk={ask} disabled={busy} />}

      <div role="log" aria-label="Questions and answers" className="mt-6 space-y-6">
        {turns.map((turn, i) => (
          <div key={turn.id} ref={i === turns.length - 1 ? lastRef : undefined} className="scroll-mt-20">
            <p className="ml-auto w-fit max-w-[85%] break-words rounded-2xl bg-brand px-4 py-2.5 font-semibold text-on-brand">
              <span className="sr-only">You asked: </span>
              {turn.question}
            </p>
            {turn.answer ? (
              <Answer answer={turn.answer} products={products} onAsk={ask} busy={busy} latest={i === turns.length - 1} />
            ) : turn.failed || !busy ? (
              <div className="mt-3 rounded-2xl border border-line bg-card p-5">
                <p className="text-bad">We couldn't get an answer. Check your connection, then try again.</p>
                <button type="button" disabled={busy} onClick={() => ask(turn.question)} className={`mt-2 min-h-[44px] rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`}>
                  Try again
                </button>
              </div>
            ) : (
              <p className="mt-3 text-soft">Looking it up… The first answer can take up to a minute.</p>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="sticky bottom-0 mt-6 flex gap-2 bg-page py-4"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Your question"
          placeholder="Ask about a price"
          autoComplete="off"
          maxLength={200}
          className="min-h-[52px] min-w-0 flex-1 rounded-xl border border-edge bg-card px-4 text-lg text-ink placeholder:text-muted focus:border-good focus:outline-none focus:ring-2 focus:ring-good/30"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className={`flex min-h-[52px] items-center gap-2 rounded-xl bg-brand px-5 font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50 ${focusRing}`}
        >
          <Send className="h-5 w-5" aria-hidden="true" /> Ask
        </button>
      </form>
    </div>
  );
}
