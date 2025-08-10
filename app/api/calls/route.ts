// app/api/calls/route.ts
// API route (App Router) trả về mock list cuộc gọi.
// Khi có backend, bạn chỉ việc thay logic trong GET() để fetch DB hoặc gọi service thật.

import { NextResponse } from "next/server";

type CallRecord = {
  id: number;
  date: string; // ISO string
  caller: string;
  duration: string;
  scamRisk: number;     // 0-100
  spoofRisk: number;    // 0-100
  transcript: string;   // summary / short excerpt or full transcript
};

// MOCK DATA: thay/sửa tuỳ ý để demo
const MOCK_CALLS: CallRecord[] = [
  {
    id: 1,
    date: "2025-08-10T10:23:00Z",
    caller: "+1 234-567-890",
    duration: "5m32s",
    scamRisk: 85,
    spoofRisk: 72,
    transcript:
      "Caller asked for verification code and bank details. Mentioned urgent transfer.",
  },
  {
    id: 2,
    date: "2025-08-09T15:14:00Z",
    caller: "Unknown",
    duration: "2m18s",
    scamRisk: 22,
    spoofRisk: 92,
    transcript: "Casual chat about lunch plans and a quick reminder for a meeting.",
  },
  {
    id: 3,
    date: "2025-08-09T11:00:00Z",
    caller: "Bank Support",
    duration: "8m45s",
    scamRisk: 45,
    spoofRisk: 65,
    transcript: "Caller requested confirmation for a charge, mentioned 'one-time password'.",
  },
  // thêm vài dòng để bảng có dữ liệu
  {
    id: 4,
    date: "2025-08-08T19:05:00Z",
    caller: "+44 7000 000000",
    duration: "3m12s",
    scamRisk: 60,
    spoofRisk: 40,
    transcript: "Caller pressured for immediate payment via gift cards.",
  },
  {
    id: 5,
    date: "2025-08-07T09:30:00Z",
    caller: "Alice",
    duration: "1m10s",
    scamRisk: 10,
    spoofRisk: 98,
    transcript: "Short hello, confirm lunch time.",
  },
];

export async function GET() {
  // Trả về JSON array cuộc gọi.
  // Khi backend thật có sẵn: thay bằng gọi DB / service và trả dữ liệu thực.
  return NextResponse.json(MOCK_CALLS);
}
