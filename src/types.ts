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
}
