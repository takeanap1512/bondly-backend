import { resolveCompound, type CompoundRequest } from "./chem";
import type { MechStep, Mechanism, MoleculeData, SceneItem, ShapeKind, V3 } from "./types";

const SHAPES: ShapeKind[] = ["sphere", "box", "cylinder", "cone", "torus", "capsule", "arrow"];
const MAX_STEPS = 8;
const MAX_ITEMS = 36;
const MAX_SPECIES = 8;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function vec3(v: unknown, d: V3, lim: number): V3 {
  if (!Array.isArray(v)) return d;
  const n = (i: number, dd: number) => (typeof v[i] === "number" && Number.isFinite(v[i]) ? clamp(v[i], -lim, lim) : dd);
  return [n(0, d[0]), n(1, d[1]), n(2, d[2])];
}

function sizeOf(v: unknown, d: number | V3): number | V3 {
  if (typeof v === "number" && Number.isFinite(v)) return clamp(v, 0.05, 12);
  if (Array.isArray(v) && v.length) {
    const nums = v.filter((x) => typeof x === "number" && Number.isFinite(x)).map((x) => clamp(x as number, 0.05, 12));
    if (nums.length === 1) return nums[0];
    if (nums.length >= 2) return [nums[0], nums[1], nums[2] ?? nums[1]];
  }
  return d;
}

const speciesKey = (q: string, smiles: string) => (q || smiles).toLowerCase().replace(/\s+/g, " ").trim();

/** Chạy tối đa `limit` tác vụ cùng lúc (PubChem chỉ cho ~5 request/giây). */
async function pool<T, R>(list: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i]);
      }
    }),
  );
  return out;
}

/** Làm sạch cơ chế do Gemini sinh ra và tra PubChem cho các phân tử thật xuất hiện trong đó. */
export async function buildMechanism(
  rawTitle: unknown,
  rawSteps: unknown,
  warnings: string[],
): Promise<Mechanism | null> {
  if (!Array.isArray(rawSteps) || !rawSteps.length) return null;

  // 1) gom các phân tử cần tra (không trùng)
  const wanted = new Map<string, CompoundRequest>();
  for (const s of rawSteps.slice(0, MAX_STEPS)) {
    for (const it of Array.isArray(s?.items) ? s.items.slice(0, MAX_ITEMS) : []) {
      if (it?.kind !== "molecule") continue;
      const query = str(it.query, 120);
      const smiles = str(it.smiles, 300);
      const key = speciesKey(query, smiles);
      if (key && !wanted.has(key) && wanted.size < MAX_SPECIES) wanted.set(key, { query, smiles });
    }
  }

  // 2) tra PubChem
  const entries = [...wanted.entries()];
  const results = await pool(entries, 3, async ([key, req]) => {
    try {
      return { key, req, mol: await resolveCompound(req), err: "" };
    } catch (e) {
      return { key, req, mol: null as MoleculeData | null, err: e instanceof Error ? e.message : "" };
    }
  });
  const species: Record<string, MoleculeData> = {};
  for (const r of results) {
    if (r.mol) species[r.key] = r.mol;
    else warnings.push(`Không dựng được "${r.req.query || r.req.smiles}"${r.err ? `: ${r.err}` : " (PubChem không có chất này)"}.`);
  }

  // 3) làm sạch từng bước
  const steps: MechStep[] = [];
  for (const s of rawSteps.slice(0, MAX_STEPS)) {
    const items: SceneItem[] = [];
    const seen = new Set<string>();
    for (const it of Array.isArray(s?.items) ? s.items.slice(0, MAX_ITEMS) : []) {
      let id = str(it?.id, 40) || `item${items.length + 1}`;
      while (seen.has(id)) id += "_";
      seen.add(id);

      const common = {
        id,
        pos: vec3(it?.pos, [0, 0, 0], 12),
        rot: it?.rot ? vec3(it.rot, [0, 0, 0], 360) : undefined,
        label: str(it?.label, 28) || undefined,
        motion: sanitizeMotion(it?.motion),
      };

      if (it?.kind === "molecule") {
        const key = speciesKey(str(it.query, 120), str(it.smiles, 300));
        if (!species[key]) continue; // chất không tra được: bỏ qua
        const size = typeof sizeOf(it.size, 1.2) === "number" ? (sizeOf(it.size, 1.2) as number) : (sizeOf(it.size, 1.2) as V3)[0];
        items.push({ ...common, kind: "molecule", ref: key, size: clamp(size, 0.3, 2.6) });
      } else {
        const shape = SHAPES.includes(it?.shape) ? (it.shape as ShapeKind) : "sphere";
        items.push({
          ...common,
          kind: "shape",
          shape,
          color: str(it?.color, 20) || "grey",
          look: it?.look === "glass" || it?.look === "glow" ? it.look : "solid",
          size: sizeOf(it?.size, 1),
        });
      }
    }
    const narration = str(s?.narration, 700);
    if (narration || items.length) steps.push({ title: str(s?.title, 70) || "…", narration, items });
  }
  if (!steps.length) return null;
  return { title: str(rawTitle, 100), steps, species };
}

function sanitizeMotion(m: unknown): SceneItem["motion"] {
  const o = m as { type?: unknown; speed?: unknown; amp?: unknown; to?: unknown } | null;
  if (!o || !["spin", "pulse", "bob", "travel"].includes(String(o.type))) return undefined;
  return {
    type: o.type as "spin" | "pulse" | "bob" | "travel",
    speed: typeof o.speed === "number" ? clamp(o.speed, 0.1, 5) : undefined,
    amp: typeof o.amp === "number" ? clamp(o.amp, 0, 3) : undefined,
    to: o.to ? vec3(o.to, [0, 0, 0], 12) : undefined,
  };
}
