# Bondly Backend

API của **Bondly**, chatbot hóa sinh có mô hình phân tử 3D. Node + Express + TypeScript.

```
POST /api/chat {query, history, shown}
   ├─▶ Gemini: trả lời bằng tiếng Việt + chỉ ra các chất cần dựng 3D (JSON theo schema)
   └─▶ PubChem: tra CID, lấy tọa độ 3D (SDF), công thức, khối lượng mol, tên IUPAC
```

Gemini chỉ **nhận diện** chất và giải thích. Tọa độ nguyên tử và mọi số liệu phân tử đến từ PubChem nên không bị "bịa".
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
| `POST /api/chat` | Body `{ query: string, history?: {role: "user"\|"model", text}[], shown?: string[] }` → `{ reply, molecules[], warnings[] }` |

Chất không có cấu dạng 3D trên PubChem (muối, ion như NaCl) trả về tọa độ 2D (`dimension: "2d"`) kèm cảnh báo.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `GEMINI_API_KEY` | – | Bắt buộc khi chạy thật ([Google AI Studio](https://aistudio.google.com/apikey)) |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Đổi model; kiểm tra tên còn dùng được trong tài khoản của bạn |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin frontend được gọi API (CORS), cách nhau bằng dấu phẩy |
| `PORT` | `4000` | Cổng khi chạy local |
| `RATE_LIMIT_PER_MIN` | `8` | Số request/phút/IP (best-effort, bộ nhớ mỗi instance) |
| `MOCK` | – | `1` = không gọi Gemini |

## Cấu trúc

| File | Việc |
|---|---|
| `src/app.ts` | Express app, CORS, rate limit, route, gọi Gemini |
| `src/prompt.ts` | System prompt hóa sinh + JSON schema |
| `src/chem.ts` | Client PubChem, đọc SDF V2000 |
| `src/types.ts` | Kiểu dùng chung (bản sao của `lib/types.ts` bên frontend, sửa cả hai) |
| `src/server.ts` | Chạy local bằng `app.listen` |
| `api/index.ts`, `vercel.json` | Điểm vào khi deploy Vercel |

## Deploy lên Vercel

1. *Add New → Project* → chọn repo này (Root Directory để mặc định). Framework: Other.
2. Thêm biến `GEMINI_API_KEY`. Deploy và ghi lại URL.
3. Sau khi deploy frontend, quay lại đặt `FRONTEND_ORIGIN` = URL frontend rồi redeploy, nếu không trình duyệt bị CORS chặn.

`vercel.json` chuyển mọi đường dẫn về `api/index.ts` và cho hàm chạy tối đa 120 giây.
