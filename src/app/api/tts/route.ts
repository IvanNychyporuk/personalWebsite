import { NextResponse } from "next/server";
import { allow, clientIp, isAllowedOrigin } from "@/lib/chatbot/guard";

export const runtime = "nodejs";
export const maxDuration = 60;

// Cheap + fast voice model. Change here (or via the GEMINI_TTS_MODEL env var) to try another one.
const MODEL_TTS = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
const VOICE = "Kore";

const MAX_BODY_BYTES = 10_000;
const MAX_TEXT_CHARS = 1_200;

/** Gemini TTS models return either raw 24 kHz PCM (audio/l16) or a WAV file. The browser
 *  player expects raw 24 kHz mono 16-bit PCM, so strip a WAV header if there is one. */
function toRawPcm(base64: string, mimeType: string): string {
  if (!mimeType.toLowerCase().includes("wav")) return base64;
  const buf = Buffer.from(base64, "base64");
  const idx = buf.indexOf("data");
  if (idx < 0 || idx + 8 > buf.length) return base64;
  return buf.subarray(idx + 8).toString("base64");
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!allow("tts", clientIp(req), { perMinute: 6, perHour: 40, perDayGlobal: 400 })) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("tts: GEMINI_API_KEY is not set");
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }

  let text = "";
  try {
    const body = JSON.parse(raw);
    text = typeof body.text === "string" ? body.text.trim() : "";
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!text) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  text = text.slice(0, MAX_TEXT_CHARS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_TTS}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Read this naturally: ${text}` }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
          },
        }),
      }
    );

    if (!res.ok) {
      const detail = await res.text();
      console.error("tts: Gemini error", res.status, detail.slice(0, 300));
      return NextResponse.json({ error: "upstream", status: res.status }, { status: 503 });
    }

    const data = await res.json();
    const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inline?.data) return NextResponse.json({ error: "no_audio" }, { status: 502 });
    return NextResponse.json({ audio: toRawPcm(inline.data, inline.mimeType ?? "") });
  } catch (err) {
    console.error("tts: request failed", err);
    return NextResponse.json({ error: "upstream" }, { status: 503 });
  }
}
