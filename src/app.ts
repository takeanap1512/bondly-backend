import express, { type Request, type Response } from "express";
import cors from "cors";
import { ApiError, GoogleGenAI } from "@google/genai";
import { resolveCompound, type CompoundRequest } from "./chem";
import { buildMechanism } from "./mechanism";
import { mockMechanism } from "./mock";
import { buildUserMessage, CHAT_SCHEMA, SYSTEM_PROMPT } from "./prompt";
import { TOPIC_BRIEFS } from "./topics";
import type { ChatResponse, ChatTurn, Lang } from "./types";

// Danh sách model xoay vòng (phân tách bằng dấu phẩy). Mỗi model có quota free riêng nên chia tải giữa chúng.
const MODELS = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || "gemini-3.8-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const MODEL = MODELS.join(", ");
let rr = 0;
const LIMIT = Number(process.env.RATE_LIMIT_PER_MIN || 8);
const MAX_HISTORY = 10; // số lượt gần nhất gửi kèm cho Gemini

// Các origin của frontend được phép gọi API (cách nhau bởi dấu phẩy). "*" = cho phép tất cả.
const ORIGINS = (process.env.FRONTEND_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true); // đứng sau proxy của Vercel: lấy IP thật của người dùng

app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || ORIGINS.includes("*") || ORIGINS.includes(origin)),
    methods: ["GET", "POST", "OPTIONS"],
  }),
);
app.use(express.json({ limit: "64kb" }));

// ---------------------------------------------------------------- tiện ích

// Giới hạn đơn giản theo IP (best-effort: mỗi instance serverless có bộ nhớ riêng).
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMIT;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns = raw
    .slice(-MAX_HISTORY)
    .map((t): ChatTurn => ({ role: t?.role === "model" ? "model" : "user", text: str(t?.text, 1500) }))
    .filter((t) => t.text);
  // Gemini yêu cầu hội thoại bắt đầu bằng lượt của người dùng.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const text = err.message ?? "";
    if (err.status === 401 || err.status === 403 || /api key/i.test(text)) {
      return "Backend chưa có GEMINI_API_KEY hợp lệ. Hãy đặt biến môi trường rồi chạy lại.";
    }
    if (err.status === 503) return "Gemini đang quá tải, thử lại sau ít giây nhé.";
    if (err.status === 429) return "Gemini đang bị giới hạn tốc độ hoặc hết quota, thử lại sau ít giây.";
    if (err.status === 404) return `Không tìm thấy model trong "${MODEL}". Kiểm tra GEMINI_MODELS, mỗi tên phải là một model có trong tài khoản của bạn.`;
    return `Lỗi Gemini (${err.status}): ${text.slice(0, 300)}`;
  }
  return err instanceof Error ? err.message : "Lỗi không xác định.";
}

// ---------------------------------------------------------------- Gemini

/**
 * Xoay vòng model: mỗi request bắt đầu từ model kế tiếp (round-robin); nếu model đó trả 503/500/429/404
 * thì đổi ngay sang model sau trong danh sách. Hết một vòng mà vẫn lỗi thì chờ chút rồi thử lại một vòng nữa.
 */
async function withModels<T>(fn: (model: string) => Promise<T>, signal: AbortSignal): Promise<T> {
  const start = rr++ % MODELS.length;
  let last: unknown;
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < MODELS.length; i++) {
      const model = MODELS[(start + i) % MODELS.length];
      try {
        return await fn(model);
      } catch (err) {
        last = err;
        const next = err instanceof ApiError && [429, 500, 503, 404].includes(err.status ?? 0);
        if (!next || signal.aborted) throw err;
        console.warn(`[gemini] ${model} -> ${(err as ApiError).status}, đổi model`);
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw last;
}

/** Gemini trả lời câu hỏi và chỉ ra các chất cần dựng 3D. */
interface Asked {
  reply: string;
  items: CompoundRequest[];
  mechanismTitle: unknown;
  steps: unknown;
}

async function ask(
  query: string,
  history: ChatTurn[],
  shown: string[],
  lang: Lang,
  brief: string | undefined,
  topic: string,
  signal: AbortSignal,
): Promise<Asked> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  // MOCK=1: bỏ qua Gemini, coi câu nhập là tên/công thức và tra thẳng PubChem.
  if (process.env.MOCK === "1") return { reply: `Đang tra "${query}" trên PubChem.`, items: brief ? [] : [{ query }], ...(brief ? mockMechanism(topic) : { mechanismTitle: "", steps: [] }) };
  if (!apiKey) {
    throw new Error("Backend chưa có GEMINI_API_KEY. Hãy đặt biến môi trường (hoặc MOCK=1 để tra thẳng bằng tên chất).");
  }

  const ai = new GoogleGenAI({ apiKey });
  const result = await withModels((model) => ai.models.generateContent({
    model,
    contents: [
      ...history.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      { role: "user", parts: [{ text: buildUserMessage({ query, shown, lang, brief }) }] },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseJsonSchema: CHAT_SCHEMA,
      maxOutputTokens: 10000,
      temperature: 0.3,
      abortSignal: signal,
    },
  }), signal);

  const text = result.text;
  if (!text) {
    const why = result.promptFeedback?.blockReason ?? result.candidates?.[0]?.finishReason ?? "không rõ";
    throw new Error(`Gemini không trả về nội dung (${why}). Thử diễn đạt khác nhé.`);
  }
  let data: { reply?: unknown; compounds?: unknown; mechanismTitle?: unknown; steps?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Gemini trả về dữ liệu không đọc được, thử lại nhé.");
  }
  const items: CompoundRequest[] = (Array.isArray(data.compounds) ? data.compounds : [])
    .slice(0, 4)
    .map((c: Record<string, unknown>) => ({
      query: str(c?.query, 120),
      smiles: str(c?.smiles, 300),
      nameVi: str(c?.nameVi, 80),
      note: str(c?.note, 400),
    }))
    .filter((c: CompoundRequest) => c.query || c.smiles);
  return { reply: str(data.reply, 2000), items, mechanismTitle: data.mechanismTitle, steps: data.steps };
}

// ---------------------------------------------------------------- routes

app.get(["/", "/api/health"], (_req: Request, res: Response) => {
  res.json({ ok: true, service: "bondly-backend", model: MODEL, mock: process.env.MOCK === "1" });
});

app.post("/api/chat", async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { query?: unknown; history?: unknown; shown?: unknown; lang?: unknown; topic?: unknown };
  const query = str(body.query, 500);
  if (!query) return void res.status(400).json({ error: "Hãy nhập câu hỏi hoặc tên chất." });
  if (limited(req.ip || "local")) return void res.status(429).json({ error: "Bạn hỏi hơi nhanh, đợi một chút nhé." });

  const history = sanitizeHistory(body.history);
  const lang: Lang = body.lang === "en" || body.lang === "fr" ? body.lang : "vi";
  const topic = str(body.topic, 40);
  const brief = Object.hasOwn(TOPIC_BRIEFS, topic) ? TOPIC_BRIEFS[topic] : undefined;
  const shown = (Array.isArray(body.shown) ? body.shown : []).slice(0, 6).map((s) => str(s, 80)).filter(Boolean);
  const ctrl = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) ctrl.abort();
  });

  try {
    const { reply, items, mechanismTitle, steps } = await ask(query, history, shown, lang, brief, topic, ctrl.signal);

    const found = await Promise.all(
      items.map(async (it) => {
        try {
          return { it, mol: await resolveCompound(it), err: "" };
        } catch (e) {
          return { it, mol: null, err: e instanceof Error ? e.message : "lỗi không rõ" };
        }
      }),
    );

    const molecules = found.flatMap((f) => (f.mol ? [f.mol] : []));
    const warnings: string[] = found.flatMap((f) => {
      if (!f.mol) return [`Không dựng được "${f.it.query || f.it.smiles}"${f.err ? `: ${f.err}` : " (PubChem không có chất này)"}.`];
      if (f.mol.dimension === "2d") return [`${f.mol.title}: PubChem không có cấu dạng 3D nên mô hình nằm phẳng.`];
      return [];
    });

    const mechanism = await buildMechanism(mechanismTitle, steps, warnings);

    const out: ChatResponse = {
      reply: reply || (molecules.length || mechanism ? "" : "Mình chưa tìm thấy chất này trên PubChem."),
      molecules,
      warnings,
      ...(mechanism ? { mechanism } : {}),
    };
    res.json(out);
  } catch (err) {
    if (ctrl.signal.aborted) return;
    const status = err instanceof ApiError && err.status === 429 ? 429 : 502;
    res.status(status).json({ error: errorMessage(err) });
  }
});
