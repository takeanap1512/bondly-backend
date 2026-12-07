# Bondly Backend

API của **Bondly**, chatbot hóa học sự sống (hóa hữu cơ, hóa sinh, neuroscience, dược lý, công nghệ sinh học) có mô hình phân tử 3D và cơ chế từng bước. Node + Express + TypeScript.

```
POST /api/chat {query, history, shown, lang, topic}
   ├─▶ Gemini: trả lời (vi/en/fr) + chất cần dựng 3D + cơ chế từng bước (JSON theo schema)
   └─▶ PubChem: tra CID, lấy tọa độ 3D (SDF), công thức, khối lượng mol, tên IUPAC
       (cả cho các phân tử xuất hiện trong từng bước của cơ chế)
```

Gemini chỉ **nhận diện** chất, giải thích và bố trí cảnh. Tọa độ nguyên tử và mọi số liệu phân tử đến từ PubChem nên không bị "bịa". Các vật không phải phân tử nhỏ (receptor, enzyme, màng, DNA…) là hình khối minh họa do Gemini mô tả.
Frontend: repo `bondly-frontend`.

## Chạy local

Cần Node ≥ 20.19.

```bash
npm install
cp .env.example .env     # điền GEMINI_API_KEY
npm run dev              # http://localhost:4000
```

Chưa có key? Đặt `MOCK=1` trong `.env`: bỏ qua Gemini, tra thẳng PubChem bằng chữ nhập vào (nên gõ tên tiếng Anh hoặc công thức).

## API

| Route | Việc |
|---|---|
| `GET /api/health` | Kiểm tra sống |
| `POST /api/chat` | Body `{ query, history?: {role, text}[], shown?: string[], lang?: "vi"/"en"/"fr", topic?: string }` → `{ reply, molecules[], warnings[], mechanism? }` |

`topic` là id chủ đề có sẵn (`sn2`, `carbonyl`, `methane`, `enzyme`, `synapse`, `agonist`, `pcr`, xem `src/topics.ts`): backend gắn bản mô tả (brief) của chủ đề vào prompt để cơ chế đúng hóa học và luôn có `mechanism`. Câu hỏi tự do chỉ có `mechanism` khi Gemini thấy người dùng hỏi "hoạt động thế nào". `mechanism = { title, steps[{title, narration, items[]}], species }`, trong đó `items` là phân tử thật (`kind: "molecule"`, tham chiếu `species`) hoặc hình khối (`kind: "shape"`).

Chất không có cấu dạng 3D trên PubChem (muối, ion như NaCl) trả về tọa độ 2D (`dimension: "2d"`) kèm cảnh báo.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `GEMINI_API_KEY` | – | Bắt buộc khi chạy thật ([Google AI Studio](https://aistudio.google.com/apikey)) |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Đổi model; kiểm tra tên còn dùng được trong tài khoản của bạn |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin frontend được gọi API (CORS), cách nhau bằng dấu phẩy |
| `PORT` | `4000` | Cổng khi chạy local |
| `RATE_LIMIT_PER_MIN` | `8` | Số request/phút/IP (best-effort, bộ nhớ mỗi instance) |
| `MOCK` | – | `1` = không gọi Gemini: tra thẳng PubChem bằng chữ nhập vào; chủ đề `sn2` và `pcr` trả cơ chế mẫu |

## Cấu trúc

| File | Việc |
|---|---|
| `src/app.ts` | Express app, CORS, rate limit, route, gọi Gemini |
| `src/prompt.ts` | System prompt, JSON schema, cách ghép tin nhắn người dùng |
| `src/topics.ts` | Bản mô tả (brief) tiếng Anh cho từng chủ đề ở thanh bên |
| `src/mechanism.ts` | Làm sạch cơ chế do Gemini sinh và tra PubChem cho các phân tử trong đó |
| `src/mock.ts` | Cơ chế mẫu (SN2, PCR) cho `MOCK=1` |
| `src/chem.ts` | Client PubChem, đọc SDF V2000 |
| `src/types.ts` | Kiểu dùng chung (bản sao của `lib/types.ts` bên frontend, sửa cả hai) |
| `src/server.ts` | Chạy local bằng `app.listen` |
| `api/index.ts`, `vercel.json` | Điểm vào khi deploy Vercel |

## Deploy lên Vercel

1. *Add New → Project* → chọn repo này (Root Directory để mặc định). Framework: Other.
2. Thêm biến `GEMINI_API_KEY`. Deploy và ghi lại URL.
3. Sau khi deploy frontend, quay lại đặt `FRONTEND_ORIGIN` = URL frontend rồi redeploy, nếu không trình duyệt bị CORS chặn.

`vercel.json` chuyển mọi đường dẫn về `api/index.ts` và cho hàm chạy tối đa 120 giây.
