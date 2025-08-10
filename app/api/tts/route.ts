// app/api/tts/route.ts  (Next.js 13 App Router)
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { text } = await req.json();
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;

  if (!apiKey || !voiceId) {
    return NextResponse.json({ error: "Missing server-side ElevenLabs config" }, { status: 500 });
  }

  // NOTE: adjust URL/body according to ElevenLabs docs if endpoints changed.
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      voice_settings: { stability: 0.4, similarity_boost: 0.6 },
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => "");
    return new Response(txt || "TTS upstream error", { status: 502 });
  }

  const arrayBuffer = await resp.arrayBuffer();
  return new Response(arrayBuffer, {
    status: 200,
    headers: { "Content-Type": "audio/mpeg" },
  });
}
