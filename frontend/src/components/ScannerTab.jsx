import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  Mic,
  MicOff,
  ShieldAlert,
  Upload,
  Zap,
} from "lucide-react";
import { api } from "../api";
import TcgCard from "./TcgCard";

const TIERS = [
  { id: "supermarket", label: "Supermarket" },
  { id: "convenience_store", label: "Convenience" },
  { id: "sari_sari", label: "Sari-Sari" },
];

async function compressImageFile(file, maxDim = 800, quality = 0.72) {
  if (!file || !file.type.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name || "scan.jpg", { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export default function ScannerTab({ onScanSuccess, onCompareProduct }) {
  const [mode, setMode] = useState("camera");
  const [storeTier, setStoreTier] = useState("sari_sari");
  const [storeName, setStoreName] = useState("Aling Nena Sari-Sari");
  const [coords, setCoords] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraWarning, setCameraWarning] = useState("");
  const [hintText, setHintText] = useState("");

  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");
  const [netWeight, setNetWeight] = useState("");
  const [unit, setUnit] = useState("g");

  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.getDemoPresets().then(setPresets).catch(() => {});
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraWarning("");
    setError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraWarning("Live viewfinder needs HTTPS. Use Phone Camera below instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraWarning("Camera blocked or no camera found. Use Phone Camera below.");
    }
  };

  const captureFromVideo = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      setError("Camera feed isn't ready yet (no video signal). Wait a moment or use Phone Camera.");
      return;
    }
    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Guard against completely black/blank camera frames
    const sample = ctx.getImageData(
      Math.floor(canvas.width * 0.25),
      Math.floor(canvas.height * 0.25),
      Math.min(40, canvas.width),
      Math.min(40, canvas.height)
    ).data;
    let maxLuminance = 0;
    for (let i = 0; i < sample.length; i += 4) {
      const lum = sample[i] + sample[i + 1] + sample[i + 2];
      if (lum > maxLuminance) maxLuminance = lum;
    }
    if (maxLuminance < 18) {
      setError("Captured frame is completely black. Check camera cover/permissions or use Phone Camera.");
      return;
    }

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], "shelf-capture.jpg", { type: "image/jpeg" });
        await submitImageFile(file, true);
      },
      "image/jpeg",
      0.72
    );
  };

  const submitImageFile = async (file, alreadyCompressed = false) => {
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const optimized = alreadyCompressed ? file : await compressImageFile(file);
      const fd = new FormData();
      fd.append("file", optimized);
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
      setError("Speech input isn't supported in this browser. Use the fields below.");
      return;
    }
    setError("");
    const rec = new SpeechRec();
    rec.lang = "en-PH";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => {
      setVoiceNote(e.results[0][0].transcript);
      setListening(false);
    };
    rec.onerror = () => {
      setListening(false);
      setError("Couldn't hear audio clearly. Try again or type below.");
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
      const res = await api.scanManual({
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
      });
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
      () => setError("Location permission denied.")
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Store Stop Selector */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Store Channel
          </span>
          <button
            type="button"
            onClick={requestGps}
            className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300"
          >
            <MapPin className="h-3 w-3 text-emerald-400" />
            {coords ? `${coords.lat}, ${coords.lng}` : "GPS Pin"}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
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
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                storeTier === t.id
                  ? "bg-emerald-500 text-slate-950"
                  : "border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          placeholder="Store name"
          className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
        />
      </section>

      {/* Mode Switch */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
        {[
          { id: "camera", label: "Camera", icon: Camera },
          { id: "voice", label: "Voice / Tap", icon: Mic },
          { id: "demo", label: "Presets", icon: Zap },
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
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                mode === tab.id ? "bg-slate-800 text-emerald-400" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Camera / AR Catch View */}
      {mode === "camera" && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
          {cameraActive ? (
            <div className="space-y-2.5">
              <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-black">
                <video ref={videoRef} autoPlay playsInline muted className="h-56 w-full object-cover" />
                {/* Pokemon GO-style Corner Reticle */}
                <div className="pointer-events-none absolute inset-6">
                  <div className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-emerald-400" />
                  <div className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-emerald-400" />
                  <div className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-emerald-400" />
                  <div className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-emerald-400" />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={captureFromVideo}
                  disabled={loading}
                  className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {loading ? "Scanning..." : "Capture Tag"}
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Target Frame */}
              <div className="relative flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950 py-6 px-4 text-center">
                <div className="absolute left-3 top-3 h-3.5 w-3.5 border-l-2 border-t-2 border-emerald-500/70" />
                <div className="absolute right-3 top-3 h-3.5 w-3.5 border-r-2 border-t-2 border-emerald-500/70" />
                <div className="absolute bottom-3 left-3 h-3.5 w-3.5 border-b-2 border-l-2 border-emerald-500/70" />
                <div className="absolute bottom-3 right-3 h-3.5 w-3.5 border-b-2 border-r-2 border-emerald-500/70" />
                <Camera className="mb-1.5 h-7 w-7 text-emerald-400" />
                <p className="text-xs font-medium text-slate-300">
                  Frame the product barcode/pack and shelf price tag
                </p>
              </div>

              {cameraWarning && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-300">
                  {cameraWarning}
                </p>
              )}

              <input
                type="text"
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder="Optional price note if tag isn't visible (e.g. 10 pesos)"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400">
                  <Upload className="h-4 w-4" />
                  <span>{loading ? "Scanning..." : "Phone Camera"}</span>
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
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  Live View
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Voice / Quick-Tap */}
      {mode === "voice" && (
        <form onSubmit={handleQuickSubmit} className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900 p-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceMic}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                listening
                  ? "animate-pulse bg-rose-500 text-white"
                  : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {listening ? "Listening" : "Voice"}
            </button>
            <input
              type="text"
              value={voiceNote}
              onChange={(e) => setVoiceNote(e.target.value)}
              placeholder='e.g. "Lucky Me Pancit Canton 60g 17 pesos"'
              className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 border-t border-slate-800 pt-2.5">
            <input
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Or type product name"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Price (₱)"
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="number"
                step="0.1"
                value={netWeight}
                onChange={(e) => setNetWeight(e.target.value)}
                placeholder="Weight"
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="g">g</option>
                <option value="ml">mL</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Checking..." : "Log Price & Encounter"}
          </button>
        </form>
      )}

      {/* Demo Presets */}
      {mode === "demo" && (
        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={loading}
              onClick={() => runDemoPreset(p)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-left transition hover:border-emerald-500/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">{p.label}</span>
                <span className="shrink-0 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold tabular-nums text-emerald-400">
                  ₱{p.price.toFixed(2)} / {p.net_weight}
                  {p.unit}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{p.description}</p>
            </button>
          ))}
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Pokemon GO-style Appraisal + Spawned TCG Card */}
      {result && (
        <section className="space-y-3">
          <div
            className={`rounded-xl border p-3 ${
              result.status === "rejected_spam"
                ? "border-rose-500/50 bg-rose-950/25"
                : result.ml_analysis.shrinkflation.is_shrinkflation
                  ? "border-purple-500/50 bg-purple-950/20"
                  : "border-emerald-500/40 bg-slate-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
                {result.status === "rejected_spam" ? (
                  <span className="flex items-center gap-1 text-rose-400">
                    <ShieldAlert className="h-4 w-4" /> Entry Blocked
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Appraisal Complete
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold tabular-nums text-slate-400">
                Match {(result.sku_match.similarity * 100).toFixed(0)}% • Z={result.ml_analysis.anomaly.z_score}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-white">{result.sku_match.canonical_name}</h3>
              <span className="shrink-0 text-xs font-extrabold tabular-nums text-emerald-400">
                ₱{result.extracted.price.toFixed(2)} ({result.extracted.net_weight}
                {result.extracted.unit})
              </span>
            </div>

            <p className="mt-1 text-[11px] text-slate-400">
              {result.ml_analysis.shrinkflation.is_shrinkflation
                ? result.ml_analysis.shrinkflation.summary
                : result.ml_analysis.anomaly.reason}
            </p>

            {result.status !== "rejected_spam" && onCompareProduct && (
              <button
                type="button"
                onClick={() => onCompareProduct(result.sku_match.product_id)}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 py-2 text-xs font-bold text-emerald-400 hover:border-emerald-500/60"
              >
                Compare Store Prices <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {result.creature && <TcgCard creature={result.creature} compact />}
        </section>
      )}
    </div>
  );
}
