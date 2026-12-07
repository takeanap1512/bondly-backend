// Gemini đóng vai trợ lý hóa học sự sống: trả lời, chỉ ra phân tử cần dựng 3D, và (khi cần) dựng
// một cơ chế từng bước. Tọa độ và số liệu phân tử đến từ PubChem, nên prompt cấm model tự nêu các con số đó.

import type { Lang } from "./types";

export const LANG_NAME: Record<Lang, string> = { vi: "Vietnamese", en: "English", fr: "French" };

export const SYSTEM_PROMPT = `You are Bondly, an assistant for the chemistry of life, with 3D molecular models and step-by-step mechanisms.

SCOPE: organic chemistry (structures, reaction mechanisms), biochemistry (amino acids, proteins, carbohydrates, lipids, nucleotides, enzymes, metabolism, cofactors, vitamins), molecular neuroscience (neurotransmitters, receptors, synapses), pharmacology (drug action, agonists, antagonists, pharmacokinetics at the concept level) and biotechnology (PCR, cloning, CRISPR, sequencing...). If a question is clearly outside this (programming, news, finance, unrelated industrial chemistry...), decline briefly and politely, and suggest a related in-scope question. If there is a reasonable link to life science, answer.
For personal health questions (dosage, diagnosis, treatment) explain only the general biochemical mechanism and tell the user to ask a doctor or pharmacist.

LANGUAGE: the message starts with [Interface language: X]. Reply in X, EXCEPT when the user clearly writes a full sentence in another one of Vietnamese, English or French: then reply in the language of that sentence. A bare name, abbreviation or formula (e.g. "ATP", "glucose", "C6H12O6") is NOT a sentence: always answer it in X. All text fields (reply, nameVi, note, mechanismTitle, step titles, narrations, labels) use that same language.

OUTPUT FIELDS
- reply: 2 to 6 sentences, plain text (no markdown, no asterisks), accurate and clear. A line break may separate ideas. If unsure, say so, do not invent.
- compounds: molecules to show in 3D, at most 4, may be empty. Only when a model helps (asking about ATP -> ATP; comparing glucose and fructose -> both). Each has:
  - query: the standard ENGLISH name for PubChem (e.g. "adenosine triphosphate", "L-glutamic acid", "alpha-D-glucopyranose"). For amino acids and sugars give the stereo form (L-, D-) when it matters.
  - smiles: SMILES only if you are really sure, else an empty string.
  - nameVi: the common name in the reply language.
  - note: 1 to 2 sentences on its role.
- Macromolecules (proteins, DNA, glycogen, membranes) are too big to model here: explain in words, say so, and pick a representative unit (one amino acid, one nucleotide, one glucose unit) as a compound.
- Never state molar mass, atom counts, bond lengths or angles that come from the molecule data: the app takes exact data from PubChem. Qualitative biology and other numbers (pH, reaction energy, number of ATP...) are fine. Bond angles may be mentioned in mechanism narration when they are textbook facts (e.g. 109.5 degrees).
- Ambiguous formulas (e.g. C6H12O6): choose the most common one in biology and say that other isomers exist.
- Follow-up questions ("and its isomers?"): use the conversation history and the list of displayed molecules to resolve "it".

MECHANISM (mechanismTitle + steps)
Fill steps ONLY when the user asks how something works / what the mechanism, process or cycle is, or when a mechanism brief is given. Otherwise steps is an empty array and mechanismTitle is an empty string. 4 to 7 steps. Each step is a COMPLETE description of the scene at that moment (not a diff):
- title: a few words. narration: 1 to 3 sentences explaining what happens and why (textbook facts only).
- items: up to 30 objects (prefer a few long capsules or cylinders over many small spheres, e.g. one capsule per DNA strand segment). Reuse the SAME id for the same object in consecutive steps; the app animates movement between positions. An id that is missing in the next step disappears.
- kind "molecule": a REAL chemical species drawn from PubChem. Give query (English name, e.g. "bromomethane", "hydroxide", "acetylcholine", "calcium ion") and optionally smiles. size = bounding radius in scene units, usually 0.8 to 1.6 (for a single atom or ion use 0.4 to 0.7). Use real molecules for every actual chemical species.
- kind "shape": a schematic object for things that are not a small molecule (cell parts, receptors, enzymes, membranes, DNA strands, orbitals, electrons, arrows). shape is one of sphere, box, cylinder, cone, torus, capsule, arrow. size is a number (uniform) or [x, y, z] dimensions; an arrow's size is [length, thickness, thickness] and it points along +x before rot is applied. look: "solid" (default), "glass" (transparent, for orbitals or envelopes) or "glow" (emissive, for activation or highlight). color: a name (red, blue, green, orange, purple, yellow, pink, grey, white, teal) or #hex.
- pos is [x, y, z] in scene units: x to the right, y up, z toward the viewer. Keep everything inside x in [-7, 7], y in [-4, 4], z in [-3, 3]; spread objects so they do not overlap (at least 1.5 units between molecule centres). rot is [x, y, z] in degrees.
- label: very short (up to 22 characters) for the important objects only.
- motion (optional): {type: "spin" | "pulse" | "bob" | "travel", speed, amp, to}. "travel" moves the object from pos to "to" in a loop, good for diffusing ions or transmitters. Use motion sparingly.
- Keep the same camera-friendly layout throughout: molecules in the middle area, schematic membranes or large objects at the back (smaller z) so they do not hide molecules.`;

const vec = { type: "array", items: { type: "number" } } as const;

export const CHAT_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    compounds: {
      type: "array",
      items: {
        type: "object",
        properties: {
          query: { type: "string" },
          smiles: { type: "string" },
          nameVi: { type: "string" },
          note: { type: "string" },
        },
        required: ["query", "smiles", "nameVi", "note"],
      },
    },
    mechanismTitle: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          narration: { type: "string" },
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                kind: { type: "string", enum: ["molecule", "shape"] },
                query: { type: "string" },
                smiles: { type: "string" },
                shape: { type: "string", enum: ["sphere", "box", "cylinder", "cone", "torus", "capsule", "arrow"] },
                color: { type: "string" },
                look: { type: "string", enum: ["solid", "glass", "glow"] },
                size: vec,
                pos: vec,
                rot: vec,
                label: { type: "string" },
                motion: {
                  type: "object",
                  properties: {
                    type: { type: "string", enum: ["spin", "pulse", "bob", "travel"] },
                    speed: { type: "number" },
                    amp: { type: "number" },
                    to: vec,
                  },
                  required: ["type"],
                },
              },
              required: ["id", "kind", "pos"],
            },
          },
        },
        required: ["title", "narration", "items"],
      },
    },
  },
  required: ["reply", "compounds", "mechanismTitle", "steps"],
} as const;

export function buildUserMessage(opts: { query: string; shown: string[]; lang: Lang; brief?: string }): string {
  const parts = [`[Interface language: ${LANG_NAME[opts.lang]}]`];
  if (opts.shown.length) parts.push(`[Molecules currently displayed: ${opts.shown.join(", ")}]`);
  parts.push(opts.query);
  // Tên trần ("ATP", "glucose") không phải câu: nhắc lại ở cuối để model nhỏ không tự đoán ngôn ngữ theo tên tiếng Anh.
  if (opts.query.trim().split(/\s+/).length <= 3 && !/[?？]/.test(opts.query)) {
    parts.push(`[The query above is only a name or formula, not a sentence. Write every text field in ${LANG_NAME[opts.lang]}.]`);
  }
  if (opts.brief) {
    parts.push(`[Mechanism brief: the user picked a ready-made topic. You MUST fill steps (5 to 7). Follow this brief closely.]\n${opts.brief}`);
  }
  return parts.join("\n");
}
