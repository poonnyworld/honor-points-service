# Honor Points Service

Central API for Honor Points. Single writer for all bots (honorbot-pbz, pbz-bounty, phantom-melody). Uses the same MongoDB and `users` collection; all point changes go through this service to avoid race conditions.

In multi-stack deployment (e.g. `start-all.sh` in dev), this is **Stack 1** — run it first so MongoDB and the API are available for other bots.

## Setup

1. Copy `.env.example` to `.env` and set:
   - `MONGO_URI` – same as honorbot-pbz (e.g. `mongodb://mongodb:27017/honorbot` when on shared network)
   - `PORT` – default 3001
   - `API_KEY` – **สร้างเอง** (เช่น รัน `openssl rand -hex 24`) แล้วนำค่าเดียวกันไปใส่ใน pbz-bounty และ phantom-melody เป็น `HONOR_POINTS_API_KEY`
   - `DISCORD_TOKEN` – โทเคนบอท Discord (ใช้แอปเดียวกับ honorbot-pbz ก็ได้)
   - `BACKUP_DATABASE_CHANNEL_ID` – Channel ID ช่องที่รับไฟล์ backup ตามช่วงที่ตั้ง (default ทุก 30 นาที)
   - `BACKUP_INTERVAL_MINUTES` – (optional) 15, 30 หรือ 60 นาที; ไม่ใส่ = 30

2. Install and run:
   - `npm install && npm run build && npm start`
   - Or `npm run dev` for development

## การเข้าถึง API (Store Honor Points)

**Base URL**
- จากเครื่องคุณ (host): `http://localhost:3001`
- จาก container อื่นใน Docker (network เดียวกัน): `http://honor-points-api:3001`

**Auth ทุก request** ต้องส่งค่า `API_KEY` (ที่ตั้งใน .env) ผ่าน header อย่างใดอย่างหนึ่ง:
- `X-API-Key: <API_KEY>`
- `Authorization: Bearer <API_KEY>`

**Endpoints**

| Method | Path | Body | ความหมาย |
|--------|------|------|-----------|
| GET | `/api/users/:userId/points` | - | ดึง balance |
| POST | `/api/users/:userId/points/add` | `{ "amount": number, "username"?: string }` | บวกแต้ม |
| POST | `/api/users/:userId/points/deduct` | `{ "amount": number }` | หักแต้ม (ถ้าไม่พอจะ error) |
| POST | `/api/transfer` | `{ "fromUserId", "toUserId", "amount" }` | โอนแต้มระหว่าง user |
| POST | `/api/backup/export` | - | trigger backup ทันที ส่งไปช่อง BACKUP_DATABASE_CHANNEL_ID (honorbot-pbz เรียกเมื่อ /backup export) |

**ตัวอย่าง (curl จากเครื่องคุณ)**

```bash
# ใส่ API_KEY จริงแทน your-secret-api-key
export API_KEY="your-secret-api-key"

# ดึง balance ของ user
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3001/api/users/123456789012345678/points"

# บวก 10 แต้ม
curl -s -X POST -H "X-API-Key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"amount": 10, "username": "SomeUser"}' \
  "http://localhost:3001/api/users/123456789012345678/points/add"

# หัก 5 แต้ม
curl -s -X POST -H "X-API-Key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"amount": 5}' \
  "http://localhost:3001/api/users/123456789012345678/points/deduct"

# โอน 20 แต้ม จาก user A ไป B
curl -s -X POST -H "X-API-Key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"fromUserId": "111", "toUserId": "222", "amount": 20}' \
  "http://localhost:3001/api/transfer"
```

`userId` ต้องเป็น Discord user ID (ตัวเลข 17–19 หลัก)

## Docker (MongoDB อยู่ stack นี้)

Stack นี้มี **mongodb** + **honor-points-api** — รัน stack นี้ก่อน แล้วค่อยรัน honorbot-pbz, pbz-bounty, phantom-melody, discord-bots-logger (ทุกตัวใช้ network `honor-points-service_honor-points-network`)

**ย้ายจากโครงเดิม (MongoDB เคยอยู่ honorbot-pbz):**
1. หยุด honorbot-pbz: `cd honorbot-pbz && docker compose down` (ไม่ใส่ `-v`)
2. รัน honor-points-service: `cd honor-points-service && docker compose up -d` (จะใช้ volume เดิม `honorbot-pbz_mongodb_data`)
3. รัน honorbot-pbz (ไม่มี mongodb แล้ว): `cd honorbot-pbz && docker compose up -d`

**ครั้งแรกที่ยังไม่มี volume:** แก้ `docker-compose.yml` ลบ `external: true` และ `name: honorbot-pbz_mongodb_data` ออกจาก `volumes.mongodb_data` แล้วรัน `docker compose up -d`

**Other bots (pbz-bounty, phantom-melody):** Set in `.env`:
- `HONOR_POINTS_API_URL=http://honor-points-api:3001` (when on same Docker network)
- `HONOR_POINTS_API_KEY=<same value as this service's API_KEY>`

Then point changes (bounty deduct/add, melody pin/upvote/rewards) go through this API instead of direct MongoDB.
