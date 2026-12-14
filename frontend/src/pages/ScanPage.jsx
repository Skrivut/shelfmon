import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, CircleCheck, CircleHelp, Clock, ImageUp, Keyboard, LoaderCircle, Shrink, TriangleAlert } from "lucide-react";
import { api } from "../api";
import { CatalogNotice, focusRing } from "../components/ui";
import { DtiSource, WhatToDo } from "../components/DtiHelp";
import Field from "../components/Field";
import PackIcon from "../components/PackIcon";
import ProductPicker from "../components/ProductPicker";
import StorePicker from "../components/StorePicker";
import TagCamera from "../components/TagCamera";
import { useAccount } from "../lib/account";
import { useCatalog } from "../lib/catalog";
import { openPhoto, prepare, readPhoto, startReader } from "../lib/ocr";
import { packFor } from "../lib/packs";
import { monthYear, peso, tooLow } from "../lib/prices";

const primary = `flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand px-5 font-bold text-on-brand hover:bg-brand-hover disabled:cursor-default disabled:opacity-50 ${focusRing}`;
const secondary = `flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-edge px-5 font-semibold text-ink hover:border-muted ${focusRing}`;

const STORE_KEY = "shelfmon-store";
const savedStore = () => {
  try {
    return localStorage.getItem(STORE_KEY) || "";
  } catch {
    return "";
  }
};

/** The name as printed on the tag, without the pack size, which has its own box. */
const productName = (text) => text.replace(/\s*\b\d+(\.\d+)?\s?(g|kg|ml|l)\b.*$/i, "").trim().slice(0, 100);

function PhotoInput({ capture, onPhoto, className, children }) {
  return (
    <label className={`${className} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-good`}>
      {children}
      <input
        type="file"
        accept="image/*"
        capture={capture}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same photo can be picked again
          if (file) onPhoto(file);
        }}
      />
    </label>
  );
}

function Start({ message, onCamera, onPhoto, onType }) {
  const liveCamera = Boolean(navigator.mediaDevices?.getUserMedia);
  return (
    <>
      <p className="mt-3 leading-relaxed text-soft">
        Take a photo of the price tag to see if the price is fair. No tag? Scan the product to see what it should cost.
      </p>
      {message && <p role="alert" className="mt-5 rounded-xl border border-line bg-card p-4 text-warn">{message}</p>}
      <div className="mt-6 space-y-3">
        {liveCamera ? (
          <button type="button" onClick={onCamera} className={primary}>
            <Camera className="h-5 w-5" aria-hidden="true" /> Open the camera
          </button>
        ) : (
          <PhotoInput capture="environment" onPhoto={(file) => onPhoto(file, "camera")} className={primary}>
            <Camera className="h-5 w-5" aria-hidden="true" /> Take a photo
          </PhotoInput>
        )}
        <PhotoInput onPhoto={(file) => onPhoto(file, "gallery")} className={secondary}>
          <ImageUp className="h-5 w-5" aria-hidden="true" /> Choose a photo
        </PhotoInput>
        <button type="button" onClick={onType} className={secondary}>
          <Keyboard className="h-5 w-5" aria-hidden="true" /> Type it instead
        </button>
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted">
        Your photo stays on this device. We only save the product, price and store.
      </p>
    </>
  );
}

/** What a product should cost, for a photo without a price tag. */
function KnownPrices({ product }) {
  const { srp, sm, shopper, shrunk } = product;
  if (!product.id) return <p className="leading-relaxed text-soft">We don't have any prices for this product yet. If you see one, you can add it.</p>;
  return (
    <div role="status">
      <dl className="divide-y divide-line border-y border-line">
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-soft">DTI suggested price{srp !== null && product.size && ` for ${product.size}`}</dt>
          <dd className="shrink-0 text-xl font-black tabular-nums text-ink">{srp === null ? "None" : peso(srp)}</dd>
        </div>
        {sm && (
          <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-soft">
              {sm.branch || "SM Markets"}{sm.size && ` for ${sm.size}`}{sm.pieces > 1 && `, each in a pack of ${sm.pieces}`}
            </dt>
            <dd className="shrink-0 text-xl font-black tabular-nums text-ink">{peso(sm.price_each)}</dd>
          </div>
        )}
        {shopper && (
          <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="min-w-0 break-words text-soft">A shopper at {shopper.store}{shopper.pieces > 1 && `, each in a pack of ${shopper.pieces}`}</dt>
            <dd className="shrink-0 text-xl font-black tabular-nums text-ink">{peso(shopper.price / shopper.pieces)}</dd>
          </div>
        )}
      </dl>
      <DtiSource product={product} className="mt-3" />
      {shrunk && (
        <p className="mt-3 leading-relaxed text-soft">
          <span className="font-bold text-small">This pack shrank.</span> It was {shrunk.before.size} in {monthYear(shrunk.before.list)} and is now {shrunk.after.size}.
        </p>
      )}
      <Link to={`/app/product/${product.id}`} className={`mt-2 inline-flex min-h-[44px] items-center rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`}>
        See this product's details
      </Link>
    </div>
  );
}

const PLACES = [
  { id: "shelf", label: "On the shelf" },
  { id: "online", label: "Online" },
];

function PlaceChoice({ value, onChange, error }) {
  return (
    <fieldset aria-describedby={error ? "seen-error" : undefined}>
      <legend className="text-sm font-semibold text-soft">Where did you see this price?</legend>
      <div className="mt-1 grid grid-cols-2 gap-3">
        {PLACES.map(({ id, label }) => (
          <label
            key={id}
            className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-good ${
              value === id ? "border-good bg-tint text-good" : `${error ? "border-bad" : "border-edge"} text-soft hover:border-muted`
            }`}
          >
            <input type="radio" name="seen" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {error && <p id="seen-error" className="mt-1 text-sm text-bad">{error}</p>}
    </fieldset>
  );
}

function Confirm({ tag, photo, source, products, onResult, onCancel }) {
  const suggestions = tag.matches.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  const [product, setProduct] = useState(tag.sure ? suggestions[0] : null);
  const [price, setPrice] = useState(tag.price ? tag.price.toFixed(2) : "");
  const [size, setSize] = useState(tag.size || (tag.sure && (suggestions[0].sm?.size || suggestions[0].size)) || "");
  const [pieces, setPieces] = useState(String(tag.pieces));
  // A gallery photo is often a screenshot, so we ask instead of assuming it's from a shelf.
  const [seen, setSeen] = useState(source === "gallery" ? "" : "shelf");
  const [store, setStore] = useState(source === "gallery" ? "" : savedStore);
  // Without a price in the photo, show what the product should cost first. Adding a price is optional.
  const [adding, setAdding] = useState(source === "typed" || Boolean(tag.price));
  const [errors, setErrors] = useState({});
  const [doubt, setDoubt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stores, setStores] = useState([]);

  useEffect(() => {
    api.getStores().then(setStores, () => {}); // "Another store" still works without the list
  }, []);

  const choose = (next) => {
    setProduct(next);
    // Keep a size read from the tag; otherwise use the product's usual one.
    if (next && !tag.size) setSize(next.sm?.size || next.size || "");
  };

  const choosePlace = (place) => {
    if (place !== seen) setStore(place === "shelf" ? savedStore() : "");
    setSeen(place);
  };

  const submit = async (event, confirmed = false) => {
    event?.preventDefault();
    const amount = /^\d+(\.\d{1,2})?$/.test(price.trim()) ? Number(price) : 0;
    const count = /^\d+$/.test(pieces.trim()) ? Number(pieces) : 0;
    const found = {};
    if (!product) found.product = "Choose the product, or add it if it's not listed.";
    if (!(amount > 0 && amount <= 100000)) found.price = "Enter the price, like 38.50.";
    if (!(count >= 1 && count <= 500)) found.pieces = "Enter 1 or more.";
    if (!seen) found.seen = "Choose one.";
    if (seen && store.trim().length < 2) found.store = seen === "online" ? "Enter the website or online store." : "Choose the store.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const result = await api.saveScan({
        product_id: product.id || null,
        product_name: product.name.slice(0, 120),
        size: size.trim(),
        pieces: count,
        price: amount,
        seen,
        store: store.trim(),
        source,
        confirmed,
      });
      try {
        if (seen === "shelf") localStorage.setItem(STORE_KEY, store.trim());
      } catch {
        // Private browsing: the store just won't be remembered.
      }
      if (result.saved) onResult({ ...result, product, price: amount, pieces: count, size: size.trim() });
      else setDoubt(amount);
    } catch {
      setErrors({ form: "We couldn't check that. Check your connection, then try again." });
    } finally {
      setBusy(false);
    }
  };

  if (doubt) {
    return (
      <div role="alert" className="mt-6 rounded-xl border border-line bg-card p-5">
        <p className="text-xl font-bold text-ink">Is {peso(doubt)} right?</p>
        <p className="mt-1 leading-relaxed text-soft">That's very far from this product's usual price, so it may be a typing mistake. If it's right, we'll send it for review.</p>
        <div className="mt-5 space-y-3">
          <button type="button" onClick={() => setDoubt(null)} className={primary}>Fix the price</button>
          <button type="button" disabled={busy} onClick={() => submit(null, true)} className={secondary}>It's right, send for review</button>
        </div>
        {errors.form && <p className="mt-3 text-bad">{errors.form}</p>}
      </div>
    );
  }

  const picture = photo && <img src={photo} alt="Your photo" className="max-h-56 w-full rounded-xl bg-card object-contain" />;
  const picker = <ProductPicker products={products} suggestions={suggestions} printed={tag.sure ? "" : tag.printed} value={product} onChange={choose} error={errors.product} />;

  if (!adding) {
    return (
      <div className="mt-5 space-y-5">
        {picture}
        <p className="leading-relaxed text-soft">
          {product ? "We couldn't read a price in this photo, but here are the prices we know for this product." : "We couldn't read a price in this photo. Choose the product to see the prices we know."}
        </p>
        {picker}
        {product && <KnownPrices product={product} />}
        <div className="space-y-3">
          {product && <button type="button" onClick={() => setAdding(true)} className={primary}>Check a price I see</button>}
          <button type="button" onClick={onCancel} className={secondary}>Start over</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mt-5 space-y-5">
      {picture}
      <p className="leading-relaxed text-soft">
        {tag.price ? "Check what we read against your photo, and fix anything that's wrong." : "Copy these from the price tag."}
      </p>
      {picker}
      <Field
        id="price"
        label="Price you saw (₱)"
        inputMode="decimal"
        maxLength={9}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        error={errors.price}
        hint={tag.price ? undefined : "Include the centavos, even if they're printed small."}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field id="size" label="Pack size" placeholder="150g" maxLength={20} value={size} onChange={(e) => setSize(e.target.value)} />
        <Field id="pieces" label="Pieces in the pack" inputMode="numeric" maxLength={3} value={pieces} onChange={(e) => setPieces(e.target.value)} error={errors.pieces} />
      </div>
      <PlaceChoice value={seen} onChange={choosePlace} error={errors.seen} />
      {seen === "online" ? (
        <Field id="store" label="Website or online store" placeholder="SM Markets" maxLength={80} value={store} onChange={(e) => setStore(e.target.value)} error={errors.store} />
      ) : (
        seen && <StorePicker stores={stores} value={store} onChange={setStore} error={errors.store} />
      )}
      {errors.form && <p role="alert" className="text-bad">{errors.form}</p>}
      <div className="space-y-3">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Checking…" : "Check this price"}</button>
        <button type="button" onClick={onCancel} className={secondary}>Start over</button>
      </div>
    </form>
  );
}

function verdict(r) {
  const each = r.pieces > 1 ? ` (${peso(r.price_each)} each)` : "";
  // The shopper saying "it's right" isn't proof, so a doubtful price gets no verdict until it's reviewed.
  if (["above_srp", "within_srp"].includes(r.status) && (r.flag === "unlikely" || tooLow(r.price_each, r.srp))) {
    return {
      Icon: Clock,
      tone: "text-ink",
      title: "Not confirmed yet",
      detail: `You saw ${peso(r.price)}${each}, but DTI suggests ${peso(r.srp)}. That's a big difference, so we can't say if it's fair until someone reviews it.`,
      doubtful: true,
    };
  }
  switch (r.status) {
    case "above_srp":
      return {
        Icon: TriangleAlert,
        tone: "text-warn",
        title: `${peso(r.difference)} above the suggested price`,
        detail: `You saw ${peso(r.price)}${each}. DTI suggests ${peso(r.srp)}.`,
      };
    case "within_srp":
      return {
        Icon: CircleCheck,
        tone: "text-good",
        title: "Fair price",
        detail: `You saw ${peso(r.price)}${each}. ${r.difference === 0 ? "That matches" : `That's ${peso(-r.difference)} below`} DTI's suggested price.`,
      };
    case "size_mismatch":
      return {
        Icon: CircleHelp,
        tone: "text-ink",
        title: "Can't compare this size",
        detail: `DTI's ${peso(r.srp)} is for ${r.dti_size}${r.size ? `, but this pack is ${r.size}` : ", and we don't know this pack's size"}.`,
      };
    default:
      return {
        Icon: CircleHelp,
        tone: "text-ink",
        title: "No DTI price to compare",
        detail: "We don't have a DTI price for this one, so we can't call it fair or overpriced.",
      };
  }
}

function Result({ result, onAgain }) {
  const { user } = useAccount();
  const { Icon, tone, title, detail, doubtful } = verdict(result);
  const { product, smaller_pack: smaller } = result;
  const past = !smaller && product.shrunk;
  return (
    <div className="mt-6">
      <div role="status">
        <div className="flex items-center gap-3">
          <PackIcon pack={packFor(product)} size={48} />
          <p className="min-w-0 break-words text-soft">{product.name}{result.size && `, ${result.size}`}</p>
        </div>
        <div className="mt-4 flex items-start gap-3">
          <Icon className={`mt-1 h-8 w-8 shrink-0 ${tone}`} aria-hidden="true" />
          <div>
            <p className={`text-2xl font-black leading-tight ${tone}`}>{title}</p>
            <p className="mt-2 leading-relaxed text-soft">{detail}</p>
            <DtiSource product={product} className="mt-2" />
          </div>
        </div>
        {(smaller || past) && (
          <div className="mt-5 flex items-start gap-3 border-t border-line pt-5">
            <Shrink className="mt-0.5 h-6 w-6 shrink-0 text-small" aria-hidden="true" />
            <p className="leading-relaxed text-soft">
              {smaller ? (
                <><span className="font-bold text-small">Smaller pack.</span> Our record for this product is {smaller.listed_size}, so you'd get {smaller.less_pct}% less.</>
              ) : (
                <><span className="font-bold text-small">This pack shrank.</span> It was {past.before.size} in {monthYear(past.before.list)} and is now {past.after.size}.</>
              )}
            </p>
          </div>
        )}
        <p className="mt-5 border-t border-line pt-5 text-sm leading-relaxed text-muted">
          {doubtful ? "Thanks! We sent your price for review. Other shoppers won't see it unless it's approved." : "Thanks! Your price is saved and waiting for review."}
          {!doubtful && ["unusual", "unlikely"].includes(result.flag) && " It's different from this product's usual prices, so it's marked for a closer look."}{" "}
          {user ? (
            <Link to="/account" className={`rounded text-ink underline underline-offset-4 hover:text-good ${focusRing}`}>See your scans</Link>
          ) : (
            <><Link to="/signup" className={`rounded text-ink underline underline-offset-4 hover:text-good ${focusRing}`}>Create an account</Link> to keep track of your next ones.</>
          )}
        </p>
      </div>
      {result.status === "above_srp" && !doubtful && <div className="mt-6"><WhatToDo product={product} /></div>}
      <div className="mt-6 space-y-3">
        <button type="button" onClick={onAgain} className={primary}>Scan another tag</button>
        {product.id && <Link to={`/app/product/${product.id}`} className={secondary}>See this product's details</Link>}
      </div>
    </div>
  );
}

const EMPTY_TAG = { price: null, size: "", pieces: 1, matches: [], sure: false };

export default function ScanPage() {
  const { products, error, retry } = useCatalog();
  const [step, setStep] = useState("start");
  const [message, setMessage] = useState("");
  const [scan, setScan] = useState(null);
  const headingRef = useRef(null);
  const job = useRef(0);

  useEffect(() => {
    startReader().catch(() => {}); // get ready while the shopper finds the tag; errors show when they scan
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (step !== "start") headingRef.current?.focus();
  }, [step]);

  const restart = (text = "") => {
    job.current += 1; // ignore a reading that's still running
    setMessage(text);
    setScan(null);
    setStep("start");
  };

  const read = async (picture, area, source) => {
    const current = ++job.current;
    const canvas = prepare(picture, area);
    // Copy it at full detail now, because the live camera stops when the next screen opens.
    const frame = document.createElement("canvas");
    const scale = Math.min(1, 4000 / Math.max(area.width, area.height)); // some phones can't draw anything bigger
    const whole = { x: 0, y: 0, width: Math.round(area.width * scale), height: Math.round(area.height * scale) };
    frame.width = whole.width;
    frame.height = whole.height;
    frame.getContext("2d").drawImage(picture, area.x, area.y, area.width, area.height, 0, 0, whole.width, whole.height);
    setStep("reading");
    try {
      const { name, lines } = await readPhoto(frame, whole, canvas);
      const tag = await api.readTag(lines);
      if (current !== job.current) return;
      if (tag.several) {
        restart("That photo shows several products. Scan one at a time, or crop the photo to just one.");
        return;
      }
      if (!tag.price && !tag.matches.length) {
        restart("We couldn't read that photo. Move closer, avoid glare and try again, or type it instead.");
        return;
      }
      setScan({ tag: { ...tag, printed: productName(name) }, source, photo: canvas.toDataURL("image/jpeg", 0.8) });
      setStep("confirm");
    } catch {
      if (current === job.current) restart("Something went wrong while reading the photo. Check your connection, then try again.");
    }
  };

  const readFile = async (file, source) => {
    try {
      const image = await openPhoto(file);
      read(image, { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight }, source);
    } catch {
      restart("We couldn't open that file. Please choose a photo.");
    }
  };

  const titles = { start: "Scan a price", camera: "Scan a price", reading: "Reading the photo…", confirm: "Is this right?", result: "Your price check" };
  if (scan?.tag && !scan.tag.price) titles.confirm = scan.source === "typed" ? "Type the price" : "No price found";

  return (
    <div className="max-w-lg">
      <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-black tracking-tight text-ink outline-none sm:text-4xl">
        {titles[step]}
      </h1>
      {!products ? (
        <CatalogNotice error={error} onRetry={retry} />
      ) : step === "start" ? (
        <>
          <Start
            message={message}
            onCamera={() => setStep("camera")}
            onPhoto={readFile}
            onType={() => {
              setScan({ tag: EMPTY_TAG, source: "typed" });
              setStep("confirm");
            }}
          />
          <Link to="/app" className={`mt-4 inline-flex min-h-[44px] items-center rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`}>
            Search for a product instead
          </Link>
        </>
      ) : step === "camera" ? (
        <TagCamera
          onCapture={(video, area) => read(video, area, "camera")}
          onCancel={() => restart()}
          onFail={() => restart("We couldn't open the camera. Allow it in your browser, or choose a photo instead.")}
        />
      ) : step === "reading" ? (
        <div role="status" className="py-16 text-center text-soft">
          <LoaderCircle className="mx-auto h-10 w-10 animate-spin text-good motion-reduce:animate-none" aria-hidden="true" />
          <p className="mt-4">This takes a few seconds. The first scan can take longer.</p>
          <button type="button" onClick={() => restart()} className={`mt-4 min-h-[44px] rounded-lg px-4 font-semibold text-ink underline underline-offset-4 ${focusRing}`}>
            Cancel
          </button>
        </div>
      ) : step === "confirm" ? (
        <Confirm
          {...scan}
          products={products}
          onCancel={() => restart()}
          onResult={(result) => {
            setScan({ result });
            setStep("result");
          }}
        />
      ) : (
        <Result result={scan.result} onAgain={() => restart()} />
      )}
    </div>
  );
}
