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

/** Tra PubChem và trả về phân tử đầy đủ, hoặc null nếu không tìm thấy. */
export async function resolveCompound(req: CompoundRequest): Promise<MoleculeData | null> {
  const cid = await findCid(req);
  if (!cid) return null;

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
  const sdf = await sdfRes.text();
  const { atoms, bonds } = parseSdf(sdf);

  let p: Record<string, string | number> = {};
  if (propRes.ok) {
    const json = (await propRes.json()) as { PropertyTable?: { Properties?: Record<string, string | number>[] } };
    p = json.PropertyTable?.Properties?.[0] ?? {};
  }

  return {
    cid,
    title: String(p.Title ?? req.query),
    nameVi: req.nameVi?.slice(0, 80) || "",
    formula: String(p.MolecularFormula ?? ""),
    weight: String(p.MolecularWeight ?? ""),
    iupac: String(p.IUPACName ?? ""),
    smiles: String(p.ConnectivitySMILES ?? req.smiles ?? ""),
    note: req.note?.slice(0, 400) || "",
    dimension,
    atoms,
    bonds,
    sdf,
  };
}
