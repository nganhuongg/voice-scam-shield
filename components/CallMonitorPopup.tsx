// components/CallMonitorPopup.tsx
"use client";

import React, { useEffect, useRef, useState } from "react";
import { MicClient } from "../lib/micClient"; // adjust path if needed

// thresholds + cooldown
const DANGER_THRESHOLD = 60;
const CAUTION_THRESHOLD = 30;
const ALERT_COOLDOWN_MS = 10_000; // 10s cooldown

// Fallback: browser TTS
function speakFallback(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.cancel(); // optional: stop previous
    window.speechSynthesis.speak(u);
  } catch (e) {
    console.warn("speechSynthesis failed", e);
  }
}

// Preferred: call server proxy /api/tts and play returned audio
async function playTtsViaProxy(text: string) {
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      console.warn("TTS proxy failed", res.status);
      speakFallback(text);
      return;
    }
    const buf = await res.arrayBuffer();
    const blob = new Blob([buf], { type: "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    // autoplay policies: play when user interacted (in call scenario user already allowed mic)
    await audio.play().catch((err) => {
      console.warn("audio.play() failed, fallback to speechSynthesis", err);
      speakFallback(text);
    });
    // cleanup URL after finished
    audio.onended = () => URL.revokeObjectURL(url);
  } catch (err) {
    console.error("playTtsViaProxy error", err);
    speakFallback(text);
  }
}

const STORAGE_KEY_HISTORY = "vss_calls";
const STORAGE_KEY_ACTIVE_CALL = "vss_active_call";
const CHANNEL_NAME = "vss_call_channel";

const SAMPLE_PHRASES = [
  "Hello, can you confirm your identity?",
  "Your verification code is 123456.",
  "We need to process the payment now.",
  "Please do not share this code with anyone.",
  "We are from the bank, please confirm your account number.",
];

function getColorClass(value: number) {
  if (value >= 60) return "bg-red-500";
  if (value >= 30) return "bg-yellow-500";
  return "bg-green-500";
}

function clampPct(v: number) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function formatDuration(ms: number) {
  const totalSec = Math.floor(ms / 1000);
  const s = totalSec % 60;
  const m = Math.floor((totalSec % 3600) / 60);
  const h = Math.floor(totalSec / 3600);
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(
      s
    ).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

type Props = {
  isCallActive?: boolean;
  onSave?: (record: any) => void;
  allowManualControl?: boolean;
};



export default function CallMonitorPopup({
  isCallActive,
  onSave,
  allowManualControl = false,
}: Props) {
  const [visible, setVisible] = useState<boolean>(true);
  const [internalActive, setInternalActive] = useState<boolean>(false);
  const active = typeof isCallActive === "boolean" ? isCallActive : internalActive;

  const [scamRisk, setScamRisk] = useState<number>(5);
  const [spoofRisk, setSpoofRisk] = useState<number>(5);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const riskHistoryRef = useRef<number[]>([]);
  const spoofHistoryRef = useRef<number[]>([]);
  const transcriptSegRef = useRef<string[]>([]);
  const startTsRef = useRef<number | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const micRef = useRef<MicClient | null>(null);

  const handleWorkerMessage = (e: MessageEvent) => {
    const data = e.data;
    if (!data) return;
    if (typeof data.scamRisk === "number") {
      setScamRisk(data.scamRisk);
      riskHistoryRef.current.push(data.scamRisk);
    }
    if (typeof data.spoofRisk === "number") {
      setSpoofRisk(data.spoofRisk);
      spoofHistoryRef.current.push(data.spoofRisk);
    }
    if (data.phrase) {
      transcriptSegRef.current.push(data.phrase);
    }
    if (startTsRef.current) {
      setElapsedMs(Date.now() - startTsRef.current);
    }
    persistActiveSnapshot();
    channelRef.current?.postMessage({ action: "update" });
  };

  // lưu lần alert trước
const lastAlertRef = useRef<{ level: "none" | "caution" | "danger"; ts: number }>({
  level: "none",
  ts: 0,
});

// hàm beep ngắn
function playBeep(count = 1, intervalMs = 200) {
  let i = 0;
  const beepOnce = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 900; // Hz
      gain.gain.setValueAtTime(0.5, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.30); // 150ms
    } catch (err) {
      console.warn("Beep failed", err);
    }
  };

  const interval = setInterval(() => {
    beepOnce();
    i++;
    if (i >= count) clearInterval(interval);
  }, intervalMs);
}

// gọi alert
function doAlert(level: "caution" | "danger") {
  if (level === "danger") {
    // Danger → beep 3 lần
    playBeep(3, 250);
  } else {
    // Caution → beep 1 lần
    playBeep(1);
  }
  lastAlertRef.current = { level, ts: Date.now() };
}

// theo dõi khi scamRisk hoặc spoofRisk vượt ngưỡng
useEffect(() => {
  const s = scamRisk;
  const v = spoofRisk;

  const now = Date.now();
  const levelNow =
    s >= DANGER_THRESHOLD || v >= DANGER_THRESHOLD
      ? "danger"
      : s >= CAUTION_THRESHOLD || v >= CAUTION_THRESHOLD
      ? "caution"
      : "none";

  if (levelNow === "none") return;

  const last = lastAlertRef.current;
  const cooldownPassed = now - last.ts > ALERT_COOLDOWN_MS;
  const escalated =
    (last.level === "none" && levelNow !== "none") ||
    (last.level === "caution" && levelNow === "danger");

  if (escalated || (levelNow !== last.level && cooldownPassed)) {
    doAlert(levelNow as "caution" | "danger");
  }
}, [scamRisk, spoofRisk]);
 
  
  function startMock() {
    startTsRef.current = Date.now();
    setElapsedMs(0);
    riskHistoryRef.current = [];
    spoofHistoryRef.current = [];
    transcriptSegRef.current = [];

    try {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      workerRef.current = new Worker("/mockMonitorWorker.js");
      workerRef.current.onmessage = handleWorkerMessage;
      workerRef.current.postMessage({ type: "config", phrases: SAMPLE_PHRASES });
    } catch (err) {
      console.warn("Worker creation failed, fallback to in-thread mock", err);
      fallbackInThreadMockStart();
    }

    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = setInterval(() => {
      if (startTsRef.current) setElapsedMs(Date.now() - startTsRef.current);
    }, 500);

    setInternalActive(true);
    persistActiveSnapshot();
    channelRef.current?.postMessage({ action: "start" });
  }

  function fallbackInThreadMockStart() {
    const seedRisk = Math.floor(Math.random() * 20);
    const seedSpoof = Math.floor(Math.random() * 20);
    setScamRisk(seedRisk);
    setSpoofRisk(seedSpoof);
    riskHistoryRef.current.push(seedRisk);
    spoofHistoryRef.current.push(seedSpoof);

    const metricTimer = setInterval(() => {
      setScamRisk((prev) => {
        const next = clampPct(prev + Math.round((Math.random() - 0.5) * 20));
        riskHistoryRef.current.push(next);
        return next;
      });
      setSpoofRisk((prev) => {
        const next = clampPct(prev + Math.round((Math.random() - 0.5) * 15));
        spoofHistoryRef.current.push(next);
        return next;
      });
      if (Math.random() < 0.3) {
        transcriptSegRef.current.push(SAMPLE_PHRASES[Math.floor(Math.random() * SAMPLE_PHRASES.length)]);
      }
      persistActiveSnapshot();
      channelRef.current?.postMessage({ action: "update" });
    }, 1000);

    (workerRef as any).current = {
      terminate: () => clearInterval(metricTimer),
    };
  }

  function stopMock() {
    if (workerRef.current) {
      try { workerRef.current.terminate(); } catch {}
      workerRef.current = null;
    }
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  function endMockAndSave() {
    stopMock();
    stopMic();

    const durationMs = Date.now() - (startTsRef.current ?? Date.now());
    const avgRisk = riskHistoryRef.current.length > 0
      ? Math.round(riskHistoryRef.current.reduce((a,b)=>a+b,0) / riskHistoryRef.current.length)
      : clampPct(scamRisk);
    const avgSpoof = spoofHistoryRef.current.length > 0
      ? Math.round(spoofHistoryRef.current.reduce((a,b)=>a+b,0) / spoofHistoryRef.current.length)
      : clampPct(spoofRisk);

    const record = {
      id: Date.now(),
      date: new Date(startTsRef.current ?? Date.now()).toISOString(),
      caller: "Unknown (mock)",
      duration: formatDuration(durationMs),
      scamRisk: clampPct(avgRisk),
      spoofRisk: clampPct(avgSpoof),
      transcript: transcriptSegRef.current.join(" ") || "No transcript captured (mock).",
    };

    const raw = localStorage.getItem(STORAGE_KEY_HISTORY) || "[]";
    const arr = JSON.parse(raw);
    arr.unshift(record);
    if (arr.length > 500) arr.splice(500);
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(arr));

    localStorage.removeItem(STORAGE_KEY_ACTIVE_CALL);
    channelRef.current?.postMessage({ action: "end" });

    setInternalActive(false);
    startTsRef.current = null;
    riskHistoryRef.current = [];
    spoofHistoryRef.current = [];
    transcriptSegRef.current = [];

    setSavedToast("Saved to history");
    setTimeout(()=>setSavedToast(null), 2000);

    if (onSave) {
      try { onSave(record); } catch {}
    }
  }

  function persistActiveSnapshot() {
    if (!startTsRef.current) return;
    const snap = {
      startTs: startTsRef.current,
      scamRisk,
      spoofRisk,
      transcript: transcriptSegRef.current.slice(-30)
    };
    localStorage.setItem(STORAGE_KEY_ACTIVE_CALL, JSON.stringify(snap));
  }

  function resumeFromStorage() {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_CALL);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      if (!data || !data.startTs) return false;
      startTsRef.current = data.startTs;
      setElapsedMs(Date.now() - data.startTs);
      if (typeof data.scamRisk === "number") setScamRisk(data.scamRisk);
      if (typeof data.spoofRisk === "number") setSpoofRisk(data.spoofRisk);
      transcriptSegRef.current = Array.isArray(data.transcript) ? data.transcript.slice() : [];
      setInternalActive(true);
      if (!workerRef.current) startMock();
      return true;
    } catch (err) {
      console.error("resumeFromStorage parse error", err);
      return false;
    }
  }

  useEffect(() => {
    if (typeof window.BroadcastChannel === "undefined") {
      console.warn("BroadcastChannel unsupported - multi-tab sync disabled.");
      resumeFromStorage();
      return;
    }

    channelRef.current = new BroadcastChannel(CHANNEL_NAME);
    const ch = channelRef.current;

    ch.onmessage = (ev) => {
      const { action } = ev.data || {};
      if (action === "start") {
        resumeFromStorage();
      } else if (action === "end") {
        stopMock();
        setInternalActive(false);
      } else if (action === "update") {
        resumeFromStorage();
      } else if (action === "request-state") {
        persistActiveSnapshot();
        ch.postMessage({ action: "update" });
      }
    };

    ch.postMessage({ action: "request-state" });
    resumeFromStorage();

    return () => {
      try { ch.close(); } catch {}
    };
  }, []);

  useEffect(() => {
    return () => {
      stopMock();
      stopMic();
      if (channelRef.current) {
        try { channelRef.current.close(); } catch {}
        channelRef.current = null;
      }
    };
  }, []);

  function startMicCaptureMock() {
    try {
      micRef.current = new MicClient({
        wsUrl: undefined,
        onChunk: (payload) => {
          console.debug("[MicClient chunk]", payload.seq, payload.pcm16_b64?.slice?.(0, 40));
        },
      });
      micRef.current.start().catch((err) => {
        console.warn("Mic start error", err);
      });
    } catch (err) {
      console.warn("MicClient failed to start", err);
    }
  }

  function stopMic() {
    micRef.current?.stop();
    micRef.current = null;
  }

  function handleManualStart() {
    startTsRef.current = Date.now();
    startMock();
    startMicCaptureMock();
  }
  function handleManualEnd() {
    endMockAndSave();
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 w-80 bg-white rounded-xl shadow-xl p-3 border">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-full ${active ? "bg-green-500" : "bg-gray-300"}`} />
          <div>
            <div className="text-sm font-semibold">Call Monitor</div>
            <div className="text-xs text-gray-500">{active ? `On call · ${formatDuration(elapsedMs)}` : "Idle"}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {savedToast && <div className="text-xs text-green-600">{savedToast}</div>}
          <button aria-label="Close monitor" onClick={() => setVisible(false)} className="text-gray-500 hover:text-gray-700 p-1 rounded">✖</button>
        </div>
      </div>

      {/* Scam Risk */}
      <div className="mt-3">
        <div className="flex justify-between text-xs">
          <span>Scam Risk</span>
          <span>{scamRisk}%</span>
        </div>
        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
          <div className={`${getColorClass(scamRisk)} h-3 transition-all duration-300`} style={{ width: `${scamRisk}%` }} />
        </div>
        <div className="text-xs text-gray-400 mt-1">Higher → more likely scam</div>
      </div>

      {/* Spoof Risk */}
      <div className="mt-3">
        <div className="flex justify-between text-xs">
          <span>Spoof Risk</span>
          <span>{spoofRisk}%</span>
        </div>
        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
          <div className={`${getColorClass(spoofRisk)} h-3 transition-all duration-300`} style={{ width: `${spoofRisk}%` }} />
        </div>
        <div className="text-xs text-gray-400 mt-1">Higher → more likely fake/impersonated voice</div>
      </div>

      {allowManualControl && (
        <div className="mt-3 flex gap-2">
          {!active ? (
            <button onClick={handleManualStart} className="px-2 py-1 bg-green-500 text-white text-xs rounded">Start</button>
          ) : (
            <button onClick={handleManualEnd} className="px-2 py-1 bg-red-500 text-white text-xs rounded">End</button>
          )}
        </div>
      )}
    </div>
  );
}
