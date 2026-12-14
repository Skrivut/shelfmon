import React, { useCallback, useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { api } from "../api";
import { REVIEWED } from "../components/AppShell";
import { focusRing } from "../components/ui";
import AddProduct from "../components/AddProduct";
import LoadNotice from "../components/LoadNotice";
import { useAccount } from "../lib/account";
import { useCatalog } from "../lib/catalog";
import { useLoad } from "../lib/load";
import { peso } from "../lib/prices";
import { REASONS, SOURCES, packText, shortDate } from "../lib/reviews";

const button = `min-h-[48px] rounded-xl px-5 font-bold disabled:opacity-50 ${focusRing}`;
const yes = `${button} bg-brand text-on-brand hover:bg-brand-hover`;
const no = `${button} border border-edge text-ink hover:border-muted`;

/** How the price compares with DTI's, in words. */
function comparison(scan) {
  const each = scan.price / scan.pieces;
  switch (scan.status) {
    case "above_srp":
      return { tone: "text-warn", text: `${peso(each - scan.srp)} above DTI's ${peso(scan.srp)}` };
    case "within_srp":
      return { tone: "text-soft", text: each < scan.srp ? `${peso(scan.srp - each)} below DTI's ${peso(scan.srp)}` : `Same as DTI's ${peso(scan.srp)}` };
    case "size_mismatch":
      return { tone: "text-soft", text: "DTI's price is for another size" };
    default:
      return { tone: "text-soft", text: "No DTI price" };
  }
}

/** Things worth checking before approving. */
function warnings(scan, isAdmin) {
  const list = [];
  if (scan.flag === "unlikely") list.push("Very far from this product's usual price.");
  if (scan.flag === "unusual") list.push("Different from this product's usual price.");
  if (!scan.product_id) list.push("This product isn't in our list yet.");
  if (isAdmin && scan.source === "gallery") list.push("From a gallery photo, so it could be old or from the internet.");
  if (isAdmin && scan.owner_says === "wrong") list.push(`The store disagrees: ${REASONS[scan.owner_reason].toLowerCase()}.`);
  return list;
}

function outcome(scan, isAdmin) {
  if (scan.review === "approved") return { tone: "text-good", text: scan.added ? "Approved and added to the list" : "Approved" };
  if (scan.review === "rejected") return { tone: "text-bad", text: `Rejected${isAdmin && scan.reason ? `: ${REASONS[scan.reason].toLowerCase()}` : ""}` };
  return { tone: "text-soft", text: `You said it's ${scan.owner_says}. An admin will decide.` };
}

function ScanCard({ scan, products, isAdmin, done, onDecided }) {
  const [asking, setAsking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { tone, text } = comparison(scan);
  const notes = warnings(scan, isAdmin);
  const result = done && outcome(scan, isAdmin);

  const act = async (save, decision) => {
    setBusy(true);
    setProblem("");
    try {
      await save();
      onDecided(scan, decision);
    } catch (error) {
      setProblem(error.status && error.status < 500 ? error.message : "We couldn't save that. Check your connection, then try again.");
      setBusy(false);
    }
  };
  const decide = (decision, reason) => act(() => api.reviewScan(scan.id, decision, reason), decision);
  const unlisted = isAdmin && !scan.product_id;

  return (
    <li className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold leading-snug text-ink">{scan.product_name}</h2>
          <p className="text-muted">{packText(scan) || "Size not given"}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-2xl font-black tabular-nums text-ink">{peso(scan.price)}</p>
          {scan.pieces > 1 && <p className="text-sm tabular-nums text-muted">{peso(scan.price / scan.pieces)} each</p>}
        </div>
      </div>
      <p className={`mt-1 font-semibold tabular-nums ${tone}`}>{text}</p>
      <p className="mt-3 break-words text-sm leading-relaxed text-muted">
        {scan.seen === "online" ? "Online: " : ""}{scan.store}, {shortDate(scan.created_at)}. {SOURCES[scan.source]}
        {isAdmin && ` by ${scan.shopper || "a guest"}`}.
        {isAdmin && scan.owner_says === "right" && " The store says it's right."}
      </p>
      {!done && notes.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {notes.map((note) => (
            <li key={note} className="flex items-start gap-2 text-sm leading-relaxed text-warn">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {note}
            </li>
          ))}
        </ul>
      )}

      {done ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className={`font-semibold ${result.tone}`}>{result.text}</p>
          {isAdmin && <button type="button" disabled={busy} onClick={() => decide("undo")} className={no}>Undo</button>}
        </div>
      ) : scan.mine && !isAdmin ? (
        <p className="mt-4 text-soft">You scanned this one, so an admin will check it.</p>
      ) : asking ? (
        <fieldset disabled={busy} className="mt-4">
          <legend className="font-semibold text-ink">What's wrong with it?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(REASONS).map(([key, label]) => (
              <button key={key} type="button" onClick={() => decide(isAdmin ? "reject" : "wrong", key)} className={no}>{label}</button>
            ))}
            <button type="button" onClick={() => setAsking(false)} className={`min-h-[44px] font-semibold text-soft underline underline-offset-4 sm:col-span-2 ${focusRing}`}>Cancel</button>
          </div>
        </fieldset>
      ) : adding ? (
        <AddProduct
          scan={scan}
          products={products}
          busy={busy}
          act={act}
          onApproveOnly={() => decide("approve")}
          onCancel={() => {
            setProblem("");
            setAdding(false);
          }}
          buttons={{ yes, no }}
        />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {unlisted ? (
            <button type="button" onClick={() => setAdding(true)} className={yes}>Add product</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => decide(isAdmin ? "approve" : "right")} className={yes}>{isAdmin ? "Approve" : "It's right"}</button>
          )}
          <button type="button" disabled={busy} onClick={() => setAsking(true)} className={no}>{isAdmin ? "Reject" : "It's wrong"}</button>
        </div>
      )}
      {problem && <p role="alert" className="mt-3 text-bad">{problem}</p>}
    </li>
  );
}

export default function ReviewPage() {
  const { user } = useAccount();
  const isAdmin = user.role === "admin";
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");
  const { data, error, reload } = useLoad(useCallback(() => api.getScansToReview(done), [done]));
  const { products, retry: reloadProducts } = useCatalog();

  const decided = (scan, decision) => {
    const words = { approve: "approved", right: "marked as right", reject: "rejected", wrong: "marked as wrong", undo: scan.added ? "moved back to waiting and taken off the list" : "moved back to waiting", add: "approved and added to the list", match: "matched. Check the price again, then approve or reject it" };
    setMessage(`${scan.product_name} ${words[decision]}.`);
    if (isAdmin) reloadProducts(); // an approval or undo can change what's in the list
    window.dispatchEvent(new Event(REVIEWED));
    reload();
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Review prices</h1>
      <p className="mt-3 leading-relaxed text-soft">
        {isAdmin
          ? "Only approved shelf prices are shown to shoppers."
          : `Prices shoppers saw at ${user.store}. Tell us if they're right. If you say one is wrong, an admin will check it.`}
      </p>
      <div role="group" aria-label="Show" className="mt-6 grid grid-cols-2 rounded-xl border border-line bg-card p-1">
        {[[false, "Waiting"], [true, "Done"]].map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={done === value}
            onClick={() => {
              setMessage("");
              setDone(value);
            }}
            className={`min-h-[44px] rounded-lg font-semibold ${done === value ? "bg-raised text-ink" : "text-soft hover:text-ink"} ${focusRing}`}
          >
            {label}{!value && data && ` (${data.waiting})`}
          </button>
        ))}
      </div>
      <p role="status" className={message ? "mt-4 text-good" : "sr-only"}>{message}</p>
      {error || !data ? (
        <LoadNotice error={error} onRetry={reload} />
      ) : data.scans.length ? (
        <ul className="mt-5 space-y-4">
          {data.scans.map((scan) => (
            <ScanCard key={`${scan.id}-${scan.product_id}-${done}`} scan={scan} products={products} isAdmin={isAdmin} done={done} onDecided={decided} />
          ))}
        </ul>
      ) : (
        <div className="py-14 text-center">
          {!done && <CircleCheck className="mx-auto h-10 w-10 text-good" aria-hidden="true" />}
          <p className="mt-3 text-lg font-bold text-ink">{done ? "Nothing here yet" : "All caught up"}</p>
          <p className="mt-1 text-soft">{done ? "Prices you've reviewed will show up here." : "New prices will show up here when shoppers scan them."}</p>
        </div>
      )}
    </div>
  );
}
