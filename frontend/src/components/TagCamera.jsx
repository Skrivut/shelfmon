import React, { useEffect, useRef, useState } from "react";
import { focusRing } from "./CustomerLayout";

// The part of the camera view inside the guide frame. Only this area is read.
const FRAME = { left: 0.06, top: 0.16, width: 0.88, height: 0.68 };

/** Live camera with a guide frame. Calls onCapture(video, area) with the framed part of the picture. */
export default function TagCamera({ onCapture, onCancel, onFail }) {
  const videoRef = useRef(null);
  const failRef = useRef(onFail);
  failRef.current = onFail;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream;
    let closed = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((opened) => {
        stream = opened;
        if (closed) stream.getTracks().forEach((track) => track.stop());
        else videoRef.current.srcObject = stream;
      })
      .catch(() => !closed && failRef.current());
    return () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const capture = () => {
    const video = videoRef.current;
    const { clientWidth, clientHeight } = video;
    // object-cover hides the edges of the video, so work out which part is on screen.
    const scale = Math.max(clientWidth / video.videoWidth, clientHeight / video.videoHeight);
    const offsetX = (video.videoWidth * scale - clientWidth) / 2;
    const offsetY = (video.videoHeight * scale - clientHeight) / 2;
    onCapture(video, {
      x: (offsetX + FRAME.left * clientWidth) / scale,
      y: (offsetY + FRAME.top * clientHeight) / scale,
      width: (FRAME.width * clientWidth) / scale,
      height: (FRAME.height * clientHeight) / scale,
    });
  };

  return (
    <div className="mt-6">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedData={() => setReady(true)}
          aria-label="Camera view"
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute rounded-lg border-4 border-emerald-400 shadow-[0_0_0_100vmax_rgba(2,6,23,0.55)]"
          style={{ left: `${FRAME.left * 100}%`, top: `${FRAME.top * 100}%`, width: `${FRAME.width * 100}%`, height: `${FRAME.height * 100}%` }}
        />
      </div>
      <p className="mt-3 text-center text-slate-300">Fit the price tag or product inside the frame and hold still.</p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={capture}
          disabled={!ready}
          className={`min-h-[52px] flex-1 rounded-xl bg-emerald-500 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 ${focusRing}`}
        >
          {ready ? "Take the photo" : "Opening the camera…"}
        </button>
        <button type="button" onClick={onCancel} className={`min-h-[52px] rounded-xl border border-slate-700 px-5 font-semibold text-slate-200 hover:border-slate-500 ${focusRing}`}>
          Cancel
        </button>
      </div>
    </div>
  );
}
