import { NextResponse } from "next/server";
import { allow, clientIp, isAllowedOrigin } from "@/lib/chatbot/guard";
import { SERVER_PROFILE, generateSystemInstruction } from "@/lib/chatbot/systemInstruction";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL_CHAT = process.env.GEMINI_CHAT_MODEL || "gemini-2.5-flash";

const MAX_BODY_BYTES = 40_000;
const MAX_MESSAGE_CHARS = 1_000;
const MAX_HISTORY_MESSAGES = 10;
const MAX_HISTORY_CHARS = 1_500;
const MAX_OUTPUT_TOKENS = 700;

type ChatTurn = { role: "user" | "model"; content: string };

function parseTurns(value: unknown): ChatTurn[] | null {
  if (!Array.isArray(value)) return null;
  const turns: ChatTurn[] = [];
  for (const item of value.slice(-MAX_HISTORY_MESSAGES)) {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as Record<string, unknown>;
    if ((role !== "user" && role !== "model") || typeof content !== "string") return null;
    turns.push({ role, content: content.slice(0, MAX_HISTORY_CHARS) });
  }
  return turns;
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!allow("chat", clientIp(req), { perMinute: 8, perHour: 60, perDayGlobal: 500 })) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("chat: GEMINI_API_KEY is not set");
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }

  let body: { history?: unknown; message?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const history = parseTurns(body.history ?? []);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!history || !message || message.length > MAX_MESSAGE_CHARS) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const contents = [
    ...history.map((t) => ({ role: t.role, parts: [{ text: t.content }] })),
    { role: "user", parts: [{ text: message }] },
  ];

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_CHAT}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: generateSystemInstruction(SERVER_PROFILE) }] },
          contents,
          generationConfig: {
            temperature: 0.75,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      }
    );

    if (!res.ok) {
      const detail = await res.text();
      console.error("chat: Gemini error", res.status, detail.slice(0, 300));
      return NextResponse.json({ error: "upstream", status: res.status }, { status: 503 });
    }

    const data = await res.json();
    const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join("").trim();
    return NextResponse.json({ text });
  } catch (err) {
    console.error("chat: request failed", err);
    return NextResponse.json({ error: "upstream" }, { status: 503 });
  }
}
