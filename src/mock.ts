// Cơ chế mẫu cho MOCK=1 (thử giao diện khi chưa có GEMINI_API_KEY). Định dạng giống hệt Gemini trả về.

const strand = (prefix: string, y: number, color: string, x0: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, kind: "shape", shape: "sphere", color, size: 0.28, pos: [x0 + i * 0.7, y, 0] }));

export function mockMechanism(topic: string): { mechanismTitle: string; steps: unknown[] } {
  if (topic === "sn2") {
    const br = { id: "br", kind: "molecule", query: "bromomethane", size: 1.3 };
    const oh = { id: "oh", kind: "molecule", query: "hydroxide", size: 0.7 };
    return {
      mechanismTitle: "SN2: OH⁻ + CH₃Br",
      steps: [
        { title: "Chất phản ứng", narration: "Ion hydroxide (nucleophile) và bromomethane (chất nền) còn ở xa nhau.", items: [{ ...br, pos: [2, 0, 0], label: "CH₃Br" }, { ...oh, pos: [-4, 0, 0], label: "OH⁻" }] },
        { title: "Tấn công từ phía sau", narration: "Nucleophile tiến tới carbon từ phía đối diện nhóm rời Br, theo góc 180 độ.", items: [{ ...br, pos: [2, 0, 0], label: "CH₃Br" }, { ...oh, pos: [-1.8, 0, 0], label: "OH⁻" }, { id: "arrow", kind: "shape", shape: "arrow", color: "orange", size: [1.6, 0.12, 0.12], pos: [-3.4, 1.6, 0] }] },
        { title: "Trạng thái chuyển tiếp", narration: "Carbon đồng thời nối một phần với OH và Br; ba liên kết C–H dẹt về cùng một mặt phẳng.", items: [{ ...br, pos: [1.2, 0, 0] }, { ...oh, pos: [-1.2, 0, 0] }, { id: "ts", kind: "shape", shape: "sphere", color: "yellow", look: "glow", size: 2.4, pos: [0, 0, 0], motion: { type: "pulse", amp: 0.1 } }] },
        { title: "Sản phẩm", narration: "Br⁻ rời đi, cấu hình carbon bị đảo ngược (như chiếc ô bị lật), tạo methanol.", items: [{ id: "oh", kind: "molecule", query: "methanol", size: 1.3, pos: [-1.5, 0, 0], label: "CH₃OH" }, { id: "br", kind: "molecule", query: "bromide", size: 0.6, pos: [3.5, 0, 0], label: "Br⁻" }] },
      ],
    };
  }
  if (topic === "pcr") {
    const dna = (y0: number, split: boolean) => [
      ...strand("a", split ? y0 + 0.9 : y0 + 0.35, "#3f6fb5", -4, 12),
      ...strand("b", split ? y0 - 0.9 : y0 - 0.35, "#d9822b", -4, 12),
    ];
    return {
      mechanismTitle: "PCR",
      steps: [
        { title: "DNA khuôn", narration: "DNA mạch kép chứa đoạn đích cần nhân bản.", items: dna(0, false) },
        { title: "Biến tính ~95 °C", narration: "Nhiệt làm đứt liên kết hydro, hai mạch tách nhau.", items: dna(0, true) },
        { title: "Gắn mồi ~60 °C", narration: "Hai đoạn mồi bắt cặp bổ sung vào hai đầu đoạn đích.", items: [...dna(0, true), { id: "p1", kind: "shape", shape: "capsule", color: "green", size: [0.3, 1.6, 0.3], rot: [0, 0, 90], pos: [-3, 0.9, 0.4], label: "Mồi" }] },
        { title: "Kéo dài ~72 °C", narration: "Taq polymerase kéo dài mạch mới theo chiều 5' đến 3'.", items: [...dna(0, true), { id: "taq", kind: "shape", shape: "sphere", color: "purple", look: "glow", size: 1.1, pos: [-1, 0.9, 0.6], motion: { type: "travel", to: [3, 0.9, 0.6], speed: 0.6 }, label: "Taq" }] },
      ],
    };
  }
  return { mechanismTitle: "", steps: [] };
}
