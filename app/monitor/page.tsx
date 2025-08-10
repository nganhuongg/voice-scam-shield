"use client";
import React, { useState, useEffect } from "react";

export default function MonitorPage() {
  // ====== STATE ======
  const [connected, setConnected] = useState(false); // trạng thái kết nối
  const [scamRisk, setScamRisk] = useState(0);       // % nguy cơ nội dung scam
  const [voiceAuth, setVoiceAuth] = useState(0);     // % độ tin cậy giọng nói
  const [bytesSent, setBytesSent] = useState(0);     // số bytes audio đã gửi (giả lập)
  const [transcripts, setTranscripts] = useState<string[]>([]); // transcript lưu trữ
  const [mockMode, setMockMode] = useState(true);    // chế độ giả lập

  // ====== GIẢ LẬP DỮ LIỆU ======
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>; // FIX: tương thích cả browser và Node
    if (mockMode && connected) {
      interval = setInterval(() => {
        // Random giá trị mỗi giây
        setScamRisk(Math.floor(Math.random() * 101));
        setVoiceAuth(Math.floor(Math.random() * 101));
        setBytesSent((prev) => prev + Math.floor(Math.random() * 500));
        setTranscripts((prev) => [...prev, `Sample transcript ${prev.length + 1}`]);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [mockMode, connected]);

  // ====== ĐỔ MÀU THEO GIÁ TRỊ ======
  const getColor = (value: number) => {
    if (value >= 60) return "bg-red-500";
    if (value >= 30) return "bg-yellow-500";
    return "bg-green-500";
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold text-gray-800">
          🎯 Voice Scam Shield — Monitor
        </h1>
      </div>

      {/* Connection Status */}
      <div className="flex items-center justify-center mb-4">
        <span
          className={`h-4 w-4 rounded-full mr-2 ${
            connected ? "bg-green-500" : "bg-red-500"
          }`}
        ></span>
        <span className="text-lg font-medium">
          {connected ? "Connected" : "Disconnected"}
        </span>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
        {/* Scam Risk Card */}
        <div className="bg-white shadow-md rounded-lg p-4">
          <h2 className="font-semibold text-gray-600 mb-2 text-center">Scam Risk</h2>
          <p className="text-center text-xl font-bold">{scamRisk}%</p>
          <div className="w-full bg-gray-200 rounded-full h-4 mt-2">
            <div
              className={`${getColor(scamRisk)} h-4 rounded-full transition-all duration-500`}
              style={{ width: `${scamRisk}%` }}
            ></div>
          </div>
        </div>

        {/* Voice Authenticity Card */}
        <div className="bg-white shadow-md rounded-lg p-4">
          <h2 className="font-semibold text-gray-600 mb-2 text-center">Voice Authenticity</h2>
          <p className="text-center text-xl font-bold">{voiceAuth}%</p>
          <div className="w-full bg-gray-200 rounded-full h-4 mt-2">
            <div
              className={`${getColor(voiceAuth)} h-4 rounded-full transition-all duration-500`}
              style={{ width: `${voiceAuth}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Extra Info */}
      <div className="text-center mt-6 text-gray-600">
        <p>Bytes sent: {bytesSent}</p>
        <p>Transcript lines stored: {transcripts.length}</p>
      </div>

      {/* Buttons */}
      <div className="flex justify-center mt-6 gap-4">
        <button
          onClick={() => setConnected(true)}
          className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg"
        >
          Start
        </button>
        <button
          onClick={() => setConnected(false)}
          className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg"
        >
          Stop
        </button>
      </div>

      {/* Mock Mode Toggle */}
      <div className="flex justify-center mt-4">
        <label className="flex items-center gap-2 text-gray-700">
          <input
            type="checkbox"
            checked={mockMode}
            onChange={(e) => setMockMode(e.target.checked)}
          />
          Mock Mode
        </label>
      </div>
    </div>
  );
}
