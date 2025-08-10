// public/mockMonitorWorker.js
// Web Worker that simulates continuous updates for scamRisk & voiceAuth.
// Worker runs in separate thread and is not throttled when tab is backgrounded.

let scamRisk = 5;
let voiceAuth = 95;
let phrases = [
  "Hello, can you confirm your identity?",
  "Your verification code is 123456.",
  "We need to process the payment now.",
  "Please do not share this code with anyone.",
  "We are from the bank, please confirm your account number.",
];

// clamp helper
function clampPct(v) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

// accept optional phrases from main thread
onmessage = function (e) {
  const data = e.data || {};
  if (data.type === "config" && Array.isArray(data.phrases)) {
    phrases = data.phrases;
  }
};

// post updates every 1 second
setInterval(() => {
  scamRisk = clampPct(scamRisk + Math.round((Math.random() - 0.5) * 20));
  voiceAuth = clampPct(voiceAuth + Math.round((Math.random() - 0.5) * 15));

  // occasionally emit a phrase to simulate transcript segments
  let phrase = null;
  if (Math.random() < 0.3 && phrases.length > 0) {
    phrase = phrases[Math.floor(Math.random() * phrases.length)];
  }

  postMessage({ scamRisk, voiceAuth, phrase });
}, 1000);
