import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Cpu,
  MapPin,
  Mic,
  MicOff,
  ShieldAlert,
  Sparkles,
  Store,
  Upload,
  Zap,
} from "lucide-react";
import { api } from "../api";
import CreatureSvg from "./CreatureSvg";

const TIERS = [
  { id: "supermarket", label: "Supermarket", hint: "SM / Puregold / Metro" },
  { id: "convenience_store", label: "Convenience", hint: "7-Eleven / Ministop" },
  { id: "sari_sari", label: "Sari-Sari", hint: "Neighborhood Store" },
];

export default function ScannerTab({ onScanSuccess }) {
  const [mode, setMode] = useState("camera"); // camera | voice | demo
  const [storeTier, setStoreTier] = useState("sari_sari");
  const [storeName, setStoreName] = useState("Aling Nena Sari-Sari");
  const [coords, setCoords] = useState(null);

  // Camera state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraWarning, setCameraWarning] = useState("");
  const [hintText, setHintText] = useState("");

  // Voice & Quick-Tap state
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");
  const [netWeight, setNetWeight] = useState("");
  const [unit, setUnit] = useState("g");

  // Demo presets
  const [presets, setPresets] = useState([]);

  // Submission state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.getDemoPresets().then(setPresets).catch(() => {});
    return () => stopCamera();
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraWarning("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraWarning(
        "Live viewfinder requires HTTPS on mobile browsers. Use 'Capture / Upload Photo' below to open your phone camera directly!"
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setCameraWarning(
        "Camera permission blocked or requires HTTPS. Use 'Capture / Upload Photo' below—it triggers your phone's native camera!"
      );
    }
  };

  const captureFromVideo = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], "shelf-capture.jpg", { type: "image/jpeg" });
        await submitImageFile(file);
      },
      "image/jpeg",
      0.85
    );
  };

  const submitImageFile = async (file) => {
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("store_name", storeName || "Local Store");
      fd.append("store_tier", storeTier);
      fd.append("hint_text", hintText);
      if (coords) {
        fd.append("latitude", String(coords.lat));
        fd.append("longitude", String(coords.lng));
      }
      const res = await api.scanImage(fd);
      setResult(res);
      stopCamera();
      onScanSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceMic = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Speech recognition is not supported in this browser. Type into the note box or fields below.");
      return;
    }
    setError("");
    const rec = new SpeechRec();
    rec.lang = "en-PH";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setVoiceNote(transcript);
      setListening(false);
    };
    rec.onerror = () => {
      setListening(false);
      setError("Could not capture audio. Try speaking closer or type the price.");
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const payload = {
        transcript_or_note: voiceNote,
        product_name: productName.trim() || null,
        price: price ? parseFloat(price) : null,
        net_weight: netWeight ? parseFloat(netWeight) : null,
        unit,
        store_name: storeName || "Local Store",
        store_tier: storeTier,
        source_mode: voiceNote && !productName ? "voice_input" : "quick_tap",
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      };
      const res = await api.scanManual(payload);
      setResult(res);
      onScanSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const runDemoPreset = async (preset) => {
    setLoading(true);
    setError("");
    setResult(null);
    setStoreName(preset.store_name);
    setStoreTier(preset.store_tier);
    try {
      const res = await api.scanManual({
        product_name: preset.product_name,
        brand: preset.brand,
        category: preset.category,
        price: preset.price,
        net_weight: preset.net_weight,
        unit: preset.unit,
        store_name: preset.store_name,
        store_tier: preset.store_tier,
        source_mode: "demo_preset",
      });
      setResult(res);
      onScanSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const requestGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      () => setError("GPS access denied; manual store name is still active.")
    );
  };

  return (
    <div className="space-y-4">
      {/* Retail Channel Selector */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 shadow-lg">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Store className="h-3.5 w-3.5" /> Retail Tier Benchmark
          </span>
          <button
            type="button"
            onClick={requestGps}
            className="flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700"
          >
            <MapPin className="h-3 w-3 text-emerald-400" />
            {coords ? `${coords.lat}, ${coords.lng}` : "Pin GPS"}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {TIERS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setStoreTier(t.id);
                if (t.id === "supermarket") setStoreName("SM Supermarket");
                if (t.id === "convenience_store") setStoreName("7-Eleven");
                if (t.id === "sari_sari") setStoreName("Aling Nena Sari-Sari");
              }}
              className={`rounded-xl border px-2 py-2 text-center transition ${
                storeTier === t.id
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-bold">{t.label}</div>
              <div className="truncate text-[10px] opacity-75">{t.hint}</div>
            </button>
          ))}
        </div>

        <input
          type="text"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          placeholder="Store name (e.g., Aling Nena Sari-Sari)"
          className="mt-2.5 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
        />
      </section>

      {/* Scanner Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1">
        {[
          { id: "camera", label: "AI Camera", icon: Camera },
          { id: "voice", label: "Voice / Tap", icon: Mic },
          { id: "demo", label: "Demo Presets", icon: Zap },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                if (tab.id !== "camera") stopCamera();
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === tab.id
                  ? "bg-emerald-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Mode 1: Camera & Vision OCR */}
      {mode === "camera" && (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          {cameraActive ? (
            <div className="space-y-2.5">
              <div className="relative overflow-hidden rounded-xl border border-emerald-500/40 bg-black">
                <video ref={videoRef} autoPlay playsInline muted className="h-56 w-full object-cover" />
                <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-dashed border-emerald-400/70" />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={captureFromVideo}
                  disabled={loading}
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {loading ? "Analyzing with AI & ML..." : "Capture & Scan Shelf Tag"}
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-slate-700 px-3 py-3 text-xs font-semibold text-slate-300"
                >
                  Stop
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/70 p-4 text-center">
                <Camera className="mx-auto mb-2 h-8 w-8 text-emerald-400" />
                <p className="text-xs text-slate-300">
                  Snap product packaging + shelf tag. Gemini Vision extracts product, weight, and price—then{" "}
                  <span className="font-semibold text-emerald-400">scikit-learn</span> checks shrinkflation &amp; outliers.
                </p>
              </div>

              {cameraWarning && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                  {cameraWarning}
                </p>
              )}

              <input
                type="text"
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder="Optional offline hint (e.g., 'Lucky Me 60g 17 pesos')"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-3 text-xs font-bold text-slate-950 hover:bg-emerald-400">
                  <Upload className="h-4 w-4" />
                  <span>{loading ? "Scanning..." : "Phone Camera / Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={loading}
                    onChange={(e) => submitImageFile(e.target.files?.[0])}
                  />
                </label>

                <button
                  type="button"
                  onClick={startCamera}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  Live Viewfinder
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Mode 2: Voice / Quick-Tap Sari-Sari Keypad */}
      {mode === "voice" && (
        <form onSubmit={handleQuickSubmit} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceMic}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                listening
                  ? "animate-pulse bg-rose-500 text-white"
                  : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {listening ? "Listening..." : "Speak Price"}
            </button>
            <input
              type="text"
              value={voiceNote}
              onChange={(e) => setVoiceNote(e.target.value)}
              placeholder='e.g. "Lucky Me Pancit Canton 60g 17 pesos"'
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="border-t border-slate-800 pt-2.5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Or Quick-Tap Structured Fields
            </div>
            <div className="space-y-2">
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Product Name (e.g., Nescafe Creamy White)"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Price (₱)"
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  value={netWeight}
                  onChange={(e) => setNetWeight(e.target.value)}
                  placeholder="Net Weight"
                  className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-2 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="g">grams (g)</option>
                  <option value="ml">milliliters (mL)</option>
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Running ML Verification..." : "Verify Price & Spawn ShelfMon"}
          </button>
        </form>
      )}

      {/* Mode 3: Classroom Demo Presets */}
      {mode === "demo" && (
        <section className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <p className="text-xs text-slate-400">
            One-tap test cases designed for live class demos—triggers TF-IDF matching, Shrinkflation Mutants, and Isolation Forest spam protection:
          </p>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => runDemoPreset(p)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-left transition hover:border-emerald-500/60"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300">{p.label}</span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                  ₱{p.price.toFixed(2)} / {p.net_weight}
                  {p.unit}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{p.description}</p>
            </button>
          ))}
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Live ML & Creature Verification Result */}
      {result && (
        <section
          className={`space-y-3 rounded-2xl border p-4 shadow-xl ${
            result.status === "rejected_spam"
              ? "border-rose-500/50 bg-rose-950/30"
              : result.ml_analysis.shrinkflation.is_shrinkflation
                ? "border-purple-500/50 bg-purple-950/20"
                : "border-emerald-500/40 bg-slate-900"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                {result.status === "rejected_spam" ? (
                  <span className="flex items-center gap-1 text-rose-400">
                    <ShieldAlert className="h-4 w-4" /> Spam Outlier Rejected
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Verified Retail Scan
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-base font-bold text-white">{result.sku_match.canonical_name}</h3>
              <p className="text-xs text-slate-400">
                Matched via <span className="text-emerald-300">{result.sku_match.matched_by}</span> (score{" "}
                {(result.sku_match.similarity * 100).toFixed(0)}%) • ₱{result.extracted.price.toFixed(2)} for{" "}
                {result.extracted.net_weight}
                {result.extracted.unit} (₱{result.ml_analysis.unit_price.toFixed(3)}/{result.ml_analysis.unit})
              </p>
            </div>
          </div>

          {/* ML Breakdown Pills */}
          <div className="space-y-1.5 rounded-xl bg-slate-950/80 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" /> ML Verification Pipeline
            </div>
            <p className="text-slate-300">
              <span className="font-semibold text-sky-300">Anomaly Check:</span> {result.ml_analysis.anomaly.reason}
            </p>
            <p
              className={
                result.ml_analysis.shrinkflation.is_shrinkflation ? "text-purple-300" : "text-slate-300"
              }
            >
              <span className="font-semibold">Shrinkflation:</span> {result.ml_analysis.shrinkflation.summary}
            </p>
          </div>

          {/* Spawned ShelfMon Creature */}
          {result.creature && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950 p-3">
              <CreatureSvg dna={result.creature.svg_dna_obj} size={84} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-sm font-extrabold text-white">{result.creature.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      result.creature.is_mutant
                        ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {result.creature.rarity}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-300">{result.creature.lore}</p>
                <div className="mt-2 flex gap-2 text-[10px] font-semibold text-slate-400">
                  <span>HP {result.creature.hp}</span>
                  <span>ATK {result.creature.attack}</span>
                  <span>DEF {result.creature.defense}</span>
                  <span>SPD {result.creature.speed}</span>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
