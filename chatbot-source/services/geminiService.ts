import { Message } from "../types";

// All Gemini calls go through the website's own server routes (/api/chat and /api/tts).
// The API key and the system prompt live on the server only — nothing secret ships to the browser.
// (In local Vite dev, /api is proxied to the Next.js dev server — see vite.config.ts.)

const FALLBACK_ERROR = "I apologize, but I'm having trouble connecting to Ivan's data right now.";
const RATE_LIMIT_ERROR = "You're sending messages very quickly. Please wait a moment and try again.";

export const sendMessageToGemini = async (
  history: Message[],
  newMessage: string
): Promise<string> => {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        history: history
          .filter((m) => m.role === "user" || m.role === "model")
          .slice(0, -1) // the newest user message is sent separately as `message`
          .map((m) => ({ role: m.role, content: m.content })),
        message: newMessage,
      }),
    });
    if (res.status === 429) return RATE_LIMIT_ERROR;
    if (!res.ok) {
      console.error("Chat API error:", res.status);
      return FALLBACK_ERROR;
    }
    const data = await res.json();
    return data.text || "I'm sorry, I couldn't generate a response.";
  } catch (error) {
    console.error("Chat request failed:", error);
    return FALLBACK_ERROR;
  }
};

export const generateSpeech = async (text: string): Promise<string | undefined> => {
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      console.error("TTS API error:", res.status);
      return undefined;
    }
    const data = await res.json();
    return data.audio || undefined;
  } catch (error) {
    console.error("TTS request failed:", error);
    return undefined;
  }
};
