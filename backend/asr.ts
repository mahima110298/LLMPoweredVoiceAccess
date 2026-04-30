import OpenAI from "openai";
import { toFile } from "openai/uploads";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.ASR_MODEL ?? "whisper-1";

export async function transcribe(buf: Buffer, mime: string): Promise<string> {
  const ext = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : "wav";
  const file = await toFile(buf, `audio.${ext}`, { type: mime });
  const out = await client.audio.transcriptions.create({
    model: MODEL,
    file,
    response_format: "text",
  });
  return typeof out === "string" ? out : (out as { text: string }).text;
}
