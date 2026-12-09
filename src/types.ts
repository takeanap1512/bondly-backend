// Dữ liệu dùng chung giữa frontend và backend (backend/src/types.ts là bản sao, sửa cả hai).

export interface AtomData {
  el: string; // ký hiệu nguyên tố, ví dụ "C"
  x: number;
  y: number;
  z: number;
}

export interface BondData {
  a: number; // chỉ số nguyên tử (0-based)
  b: number;
  order: number; // 1 đơn, 2 đôi, 3 ba
}

export interface MoleculeData {
  cid: number;
  title: string; // tên theo PubChem (tiếng Anh)
  nameVi: string; // tên tiếng Việt do Gemini gợi ý
  formula: string;
  weight: string;
  iupac: string;
  smiles: string;
  note: string; // chú thích ngắn do Gemini viết
  dimension: "3d" | "2d"; // "2d" = PubChem không có cấu dạng 3D, tọa độ nằm phẳng
  source?: "pubchem" | "nci"; // nguồn cấu trúc: PubChem, hoặc NCI CADD khi PubChem không có/chỉ có 2D (cid âm)
  atoms: AtomData[];
  bonds: BondData[];
  sdf: string;
}

/** Một lượt trong hội thoại gửi lên backend. */
export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export interface ChatResponse {
  reply: string;
  molecules: MoleculeData[];
  warnings: string[];
  mechanism?: Mechanism;
  /** Model Gemini đã trả lời câu này (để biết câu sai/chậm do model nào). */
  model?: string;
}

// ---------------------------------------------------------------- cơ chế từng bước

export type Lang = "vi" | "en" | "fr";
export type V3 = [number, number, number];
export type ShapeKind = "sphere" | "box" | "cylinder" | "cone" | "torus" | "capsule" | "arrow";

export interface Motion {
  type: "spin" | "pulse" | "bob" | "travel";
  speed?: number;
  amp?: number;
  to?: V3; // đích của "travel" (đi từ pos tới "to" rồi lặp lại)
}

/** Một vật trong cảnh: phân tử thật (từ PubChem) hoặc hình khối minh họa. */
export interface SceneItem {
  id: string; // giữ nguyên id giữa các bước để app làm chuyển động mượt
  kind: "molecule" | "shape";
  ref?: string; // kind = molecule: khóa trong Mechanism.species
  shape?: ShapeKind;
  color?: string; // tên màu hoặc #hex
  look?: "solid" | "glass" | "glow";
  size?: number | V3; // molecule: bán kính bao; shape: kích thước
  pos: V3;
  rot?: V3; // độ
  label?: string;
  motion?: Motion;
}

export interface MechStep {
  title: string;
  narration: string;
  items: SceneItem[];
}

export interface Mechanism {
  title: string;
  steps: MechStep[];
  species: Record<string, MoleculeData>;
}
