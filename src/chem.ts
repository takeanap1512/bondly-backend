import type { AtomData, BondData, MoleculeData } from "./types";

// Dữ liệu cấu trúc lấy từ PubChem (NCBI, miễn phí, không cần key).
// Gemini chỉ NHẬN DIỆN chất; tọa độ nguyên tử/liên kết luôn đến từ PubChem nên không bị "bịa".
const BASE = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";
const MAX_ATOMS = 400;

export interface CompoundRequest {
  query: string; // tên tiếng Anh (hoặc công thức) dùng để tra PubChem
  smiles?: string; // dự phòng khi tra theo tên không ra
  nameVi?: string;
  note?: string;
}

async function pubchem(path: string, init?: RequestInit, retry = 1): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { "User-Agent": "bondly/1.0", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    // PubChem thỉnh thoảng chậm hoặc rớt kết nối: thử lại một lần.
    if (retry > 0) return pubchem(path, init, retry - 1);
    throw new Error(err instanceof Error && err.name === "TimeoutError" ? "PubChem phản hồi quá chậm, thử lại sau." : "Không kết nối được PubChem.");
  }
  // PubChem trả 503 khi đang bận: thử lại một lần.
  if (res.status === 503 && retry > 0) {
    await new Promise((r) => setTimeout(r, 800));
    return pubchem(path, init, retry - 1);
  }
  return res;
}

async function firstCid(res: Response): Promise<number | null> {
  if (!res.ok) return null;
  const json = (await res.json()) as { IdentifierList?: { CID?: number[] } };
  const cid = json.IdentifierList?.CID?.[0];
  return typeof cid === "number" && cid > 0 ? cid : null;
}

async function findCid(req: CompoundRequest): Promise<number | null> {
  const q = req.query.trim();
  if (q) {
    const cid = await firstCid(await pubchem(`/compound/name/${encodeURIComponent(q)}/cids/JSON`));
    if (cid) return cid;
  }
  const smiles = req.smiles?.trim();
  if (smiles) {
    // SMILES có ký tự đặc biệt (#, /, \) nên gửi bằng POST thay vì nhét vào URL.
    const cid = await firstCid(
      await pubchem(`/compound/smiles/cids/JSON`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ smiles }).toString(),
      }),
    );
    if (cid) return cid;
  }
  return null;
}

/** Đọc file SDF/MOL định dạng V2000 thành danh sách nguyên tử và liên kết. */
export function parseSdf(sdf: string): { atoms: AtomData[]; bonds: BondData[] } {
  const lines = sdf.split(/\r?\n/);
  const counts = lines[3] ?? "";
  if (/V3000/.test(counts)) throw new Error("Phân tử quá lớn (định dạng V3000), chưa hỗ trợ.");
  const na = parseInt(counts.slice(0, 3), 10);
  const nb = parseInt(counts.slice(3, 6), 10);
  if (!Number.isFinite(na) || !Number.isFinite(nb) || na <= 0) throw new Error("Không đọc được cấu trúc phân tử.");
  if (na > MAX_ATOMS) throw new Error(`Phân tử có ${na} nguyên tử, vượt giới hạn ${MAX_ATOMS}.`);

  const atoms: AtomData[] = [];
  for (let i = 0; i < na; i++) {
    const l = lines[4 + i] ?? "";
    const x = parseFloat(l.slice(0, 10));
    const y = parseFloat(l.slice(10, 20));
    const z = parseFloat(l.slice(20, 30));
    const el = l.slice(31, 34).trim();
    if (![x, y, z].every(Number.isFinite) || !el) throw new Error("Dữ liệu nguyên tử bị lỗi.");
    atoms.push({ el, x, y, z });
  }

  const bonds: BondData[] = [];
  for (let i = 0; i < nb; i++) {
    const l = lines[4 + na + i] ?? "";
    const a = parseInt(l.slice(0, 3), 10) - 1;
    const b = parseInt(l.slice(3, 6), 10) - 1;
    const order = parseInt(l.slice(6, 9), 10);
    if (!(a >= 0 && a < na && b >= 0 && b < na)) continue;
    bonds.push({ a, b, order: order >= 1 && order <= 3 ? order : 1 });
  }
  return { atoms, bonds };
}

// ---------------------------------------------------------------- dự phòng: NCI CADD (CACTUS)
// Khi PubChem không có chất (hoặc chỉ có tọa độ 2D như phosphate, sulfate), nhờ NCI CACTUS dựng cấu dạng 3D từ tên hoặc SMILES.
const CACTUS = "https://cactus.nci.nih.gov/chemical/structure";

async function cactusSdf(id: string | undefined): Promise<string | null> {
  const key = id?.trim();
  if (!key) return null;
  try {
    const res = await fetch(`${CACTUS}/${encodeURIComponent(key)}/sdf?get3d=true`, {
      headers: { "User-Agent": "bondly/1.0" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return /V2000/.test(text.split(/\r?\n/)[3] ?? "") ? text : null;
  } catch {
    return null;
  }
}

const is3d = (atoms: AtomData[]) => atoms.length <= 2 || atoms.some((a) => Math.abs(a.z) > 1e-3);

const MASS: Record<string, number> = {
  H: 1.008, Li: 6.94, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Na: 22.99, Mg: 24.305, Al: 26.982,
  Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, K: 39.098, Ca: 40.078, Mn: 54.938, Fe: 55.845, Co: 58.933,
  Ni: 58.693, Cu: 63.546, Zn: 65.38, Se: 78.971, Br: 79.904, Mo: 95.95, I: 126.904,
};

/** Công thức theo quy ước Hill (C, H rồi theo thứ tự chữ cái) và khối lượng mol tính từ danh sách nguyên tử. */
function formulaOf(atoms: AtomData[]): { formula: string; weight: string } {
  const count = new Map<string, number>();
  for (const a of atoms) count.set(a.el, (count.get(a.el) ?? 0) + 1);
  const rest = [...count.keys()].filter((e) => e !== "C" && e !== "H").sort();
  const order = count.has("C") ? ["C", ...(count.has("H") ? ["H"] : []), ...rest] : [...count.keys()].sort();
  const formula = order.map((e) => e + (count.get(e)! > 1 ? count.get(e) : "")).join("");
  const known = [...count.keys()].every((e) => MASS[e] !== undefined);
  const weight = known ? [...count].reduce((sum, [e, n]) => sum + MASS[e] * n, 0).toFixed(2) : "";
  return { formula, weight };
}

/** Mã định danh âm, ổn định theo tên, để không trùng với CID của PubChem. */
function nciId(key: string): number {
  let h = 0;
  for (const ch of key.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 2_000_000_000;
  return -(h + 1);
}

async function fromCactus(req: CompoundRequest): Promise<MoleculeData | null> {
  for (const id of [req.query, req.smiles]) {
    const sdf = await cactusSdf(id);
    if (!sdf) continue;
    let parsed: { atoms: AtomData[]; bonds: BondData[] };
    try {
      parsed = parseSdf(sdf);
    } catch {
      continue;
    }
    const { formula, weight } = formulaOf(parsed.atoms);
    return {
      cid: nciId(id!.trim()),
      title: req.query || req.smiles || "",
      nameVi: req.nameVi?.slice(0, 80) || "",
      formula,
      weight,
      iupac: "",
      smiles: req.smiles ?? "",
      note: req.note?.slice(0, 400) || "",
      dimension: is3d(parsed.atoms) ? "3d" : "2d",
      source: "nci",
      atoms: parsed.atoms,
      bonds: parsed.bonds,
      sdf,
    };
  }
  return null;
}

/** Tra PubChem; nếu không có chất thì dùng NCI CADD. Trả về null khi cả hai đều không có. */
export async function resolveCompound(req: CompoundRequest): Promise<MoleculeData | null> {
  const cid = await findCid(req);
  if (cid) {
    const mol = await fromPubchem(cid, req);
    if (mol) return mol;
  }
  return fromCactus(req);
}

async function fromPubchem(cid: number, req: CompoundRequest): Promise<MoleculeData | null> {
  const [propRes, res3d] = await Promise.all([
    pubchem(`/compound/cid/${cid}/property/Title,MolecularFormula,MolecularWeight,IUPACName,ConnectivitySMILES/JSON`),
    pubchem(`/compound/cid/${cid}/SDF?record_type=3d`),
  ]);

  let dimension: "3d" | "2d" = "3d";
  let sdfRes = res3d;
  if (!sdfRes.ok) {
    // Muối, ion, kim loại... thường không có cấu dạng 3D → dùng tọa độ 2D (nằm phẳng).
    dimension = "2d";
    sdfRes = await pubchem(`/compound/cid/${cid}/SDF`);
  }
  if (!sdfRes.ok) return null;
  let sdf = await sdfRes.text();
  let { atoms, bonds } = parseSdf(sdf);

  let p: Record<string, string | number> = {};
  if (propRes.ok) {
    const json = (await propRes.json()) as { PropertyTable?: { Properties?: Record<string, string | number>[] } };
    p = json.PropertyTable?.Properties?.[0] ?? {};
  }
  const smiles = String(p.ConnectivitySMILES ?? req.smiles ?? "");

  if (dimension === "2d" && atoms.length > 2) {
    // PubChem chỉ có hình phẳng: thử dựng 3D từ SMILES (hoặc tên) qua NCI, giữ nguyên thông tin của PubChem.
    for (const id of [smiles, req.query]) {
      const alt = await cactusSdf(id);
      if (!alt) continue;
      try {
        const parsed = parseSdf(alt);
        if (is3d(parsed.atoms)) {
          sdf = alt;
          atoms = parsed.atoms;
          bonds = parsed.bonds;
          dimension = "3d";
          break;
        }
      } catch {
        /* thử nguồn kế tiếp */
      }
    }
  }

  return {
    cid,
    title: String(p.Title ?? req.query),
    nameVi: req.nameVi?.slice(0, 80) || "",
    formula: String(p.MolecularFormula ?? ""),
    weight: String(p.MolecularWeight ?? ""),
    iupac: String(p.IUPACName ?? ""),
    smiles,
    note: req.note?.slice(0, 400) || "",
    dimension,
    source: "pubchem",
    atoms,
    bonds,
    sdf,
  };
}
