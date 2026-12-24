# PROJECT CONTEXT — Thao Lược Đài (Chiến Thế Lực Online)

> Snapshot bàn giao phiên mới (gọn, tiết kiệm token). **Cấm tuyệt đối:** Không sửa dự án gốc `D:\ThaiThu\Websitemain`.

---

## 1. Tổng quan & Tech Stack

- **Thương hiệu:** **Thao Lược Đài** — game chiến thuật thời gian thực Tam Quốc (Cốt truyện 24 ải, Thế giới 22 vùng: Tranh Bá / Bạn Bè / Đấu Luyện, Thủy Chiến riêng, Đấu Rank & Phòng PK realtime).
- **FE:** Vue 3 + Vite 7 (`manualChunks`) + Pinia + Axios + `socket.io-client` + Canvas 2D + Web Audio API + PWA.
- **BE:** Node.js (ESM) + Express + `socket.io` + `mysql2/promise` + `bcryptjs` + `jsonwebtoken` + `nodemailer`.
- **DB:** MySQL / TiDB Cloud (`database/schema.sql`, auto-migrate bảng/cột khi khởi động server).
- **Deploy:** Repo `github.com/LeNguyenAG/chien-the-luc-online` (`main`). FE trên **Vercel** (`npm run build`, env: `VITE_API_URL`, `VITE_SOCKET_URL`); BE trên **Render** (`render.yaml` trỏ `backend/`, env: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `CLIENT_URL`, `SMTP_*` — không commit `.env`).
- **Lệnh local (Windows PowerShell 5.1 — dùng `npm.cmd` vì chặn `.ps1`):**
  - FE: `npm.cmd run dev` | `npm.cmd run build`
  - BE: `cd backend; npm.cmd run dev` | `node --check <file.js>`

---

## 2. Sơ đồ file cốt lõi

### Root & Cấu hình
- `vite.config.js` — Cấu hình Vite 7 + tách chunk (`vendor-*`, `battle-engine`, `battle-renderer`; `index-*.js` ~350 kB).
- `render.yaml` — Blueprint deploy Backend Node.js lên Render (`backend/`).
- `.gitignore` — Bỏ qua `node_modules/`, `dist/`, `.env*`, file tạm.
- `audio-preview/` — Script & audio nháp cục bộ lúc sáng tác nhạc nền (không import vào web).

### Frontend (`src/`)
- `src/views/ConquestView.vue` — Sảnh 22 vùng (Tranh Bá / Bạn Bè / Đấu Luyện 4 mức Bot), chọn mục tiêu giáp biên giới, Liên Minh Thảo Phạt Bá Chủ, Studio Đổi Cờ, xem trận live & Kỷ lục cá nhân.
- `src/components/SeasonTerritoryMap.vue` — Bản đồ SVG 22 vùng zoom/pan, memoize `renderedRegions`, tô màu tươi 22 vùng, chia màu đúng hướng địa lý khi hòa, cắm 22 cờ hiệu, lịch sử tiếng Việt.
- `src/components/ConquestBattleCanvas.vue` — Core battle loop Canvas 2D (DPR cap `1.25/1.5`, vòng menu bám tâm thành, phím tắt PC, Tháp cung thủ, Ngày/Đêm 4 mùa + Đêm Không Trăng chiếu đuốc, đồng hồ DOM trực tiếp, Thủy Chiến, Khán giả song song).
- `src/data/conquestEngine.js` — Đồ thị thành trì (`ensureStateRoadConnectivity` liên thông 100%, giãn 250px), chiến đấu, vận lương hậu phương → tiền tuyến (≤4 chặng), AI, thời tiết & Thủy Chiến.
- `src/data/conquestRenderer.js` — Vẽ 4 tile HD 2048×2048, thành/quân/tướng nét, tháp cung thủ, ánh sáng `multiply` mượt, sóng/gió/thủy triều.
- `src/data/flagPresets.js` — 24 mẫu cờ ánh xạ 1-1 cho 22 vùng (0 trùng) + nén ảnh cờ tải lên 96×96 (dùng chung FE/BE).
- `src/data/battleAssetManager.js` — Preload lười (`requestIdleCallback`) 22 sprite thành/quân `.webp`.
- `src/offline/season.rules.js`, `arena.rules.js` — Luật lãnh thổ 22 vùng, `neighbors` đối xứng 100% khớp SVG, luật hòa chỉ chia vùng đang tranh chấp.
- `src/data/rank.data.js`, `warfare.data.js`, `campaign.data.js`, `threeKingdomsMap.js` — Rank 10 bậc, binh chủng/vật phẩm thực tế, 24 ải Cốt truyện, đa giác 22 vùng.
- `src/stores/multiplayer.store.js`, `auth.store.js`, `campaign.store.js`, `army.store.js` — Pinia stores (Socket.IO, World/Season, JWT, Cloud Sync).
- `src/views/AuthView.vue`, `LobbyView.vue`, `RankedLobbyView.vue`, `FriendsView.vue`, `HistoryView.vue`, `ArmyUpgradeView.vue` — Auth/OTP, Sảnh chính, Rank, Bạn bè, BXH, Quân doanh.
- `src/components/DeployModal.vue`, `SupplyModal.vue`, `UpgradeModal.vue`, `ProfileModal.vue`, `MobileLandscapeGuard.vue` — Popup xuất quân, vận lương, nâng cấp, hồ sơ, khóa ngang mobile.
- `src/i18n/vi.json`, `en.json`, `geo.js`, `index.js` — Đa ngôn ngữ & tên địa danh 22 vùng.

### Backend (`backend/`), Database & Public
- `backend/src/socket/index.js` — Socket.IO (`skipMiddlewares: false`), phòng PK/Rank, `world:*` (chiến thư 60s, live battles, spectate snapshot), `mp:packet` host-authoritative.
- `backend/src/services/seasonWorld.service.js` — Đa Map `#NN` (tối đa 3 phòng/người), Bot cải trang người thật, khóa phe, ép biên giới, lưu cờ 0 trùng (`POST /api/worlds/:worldId/flag`), chiến tích Thống Nhất.
- `backend/src/services/worldSimulator.service.js` — Mô phỏng thế giới sống mỗi 10s: AI tự đánh song song, bàn giao trận khi thoát (`handoverPlayerBattleToAi`), khiên offline 6 phút, ưu tiên đánh người offline (55%, Bot thủ yếu), buff **Liên Minh Chư Hầu** (+12 momentum) đánh Bá Chủ ≥5 vùng.
- `backend/src/services/matchmaking.service.js`, `room.service.js`, `mail.service.js`, `backend/src/routes/*.routes.js` — Ghép Rank/PK, phòng, OTP email & REST API.
- `database/schema.sql` — Schema gốc (+ auto-migrate `season_worlds`, `season_world_seats`).
- `public/assets/` — 4 tile địa hình 2048×2048, `han-imperial-atlas-v1.5.1.jpg` (237 KB cho SVG sảnh), `Thaoluocdai.png` (155 KB), nhạc nền, SFX, sprite.

---

## 3. Quy ước & Ràng buộc bất biến

- **Phân tách chế độ:** Chỉ **Đấu Rank** đổi sao/`user_ranks`. **Đấu Luyện** là 100% Bot tự do. **Tranh Bá / Bạn Bè** khóa cứng phe gốc, chỉ đánh vùng giáp biên giới. **Thủy Chiến** tách riêng.
- **Biên giới & Chia đất:** `neighbors` phải đối xứng 100% khớp SVG. Khi hòa chỉ tách tỷ lệ vùng tranh chấp đúng hướng địa lý giáp bên thắng, không chia hậu phương.
- **Hậu cần & Đẻ lính:** Thành cách chiến tuyến >3 thành ngừng đẻ lính dư nhưng tự hồi về mức tối thiểu theo cấp thành nếu bị điều cạn; tự vận lương chảy từ hậu phương sâu ra tiền tuyến (≤4 chặng); mọi bản đồ phải qua `ensureStateRoadConnectivity`.
- **Ngày/Đêm:** 1 ngày = 60s khớp Lịch 12 ngày/4 mùa (Hạ Chí 15h sáng, Đông Chí 15h tối); ánh sáng `multiply` mượt (tối không mờ); Đêm Không Trăng ẩn thành/quân địch ngoài bán kính đuốc ta.
- **Chống hồi quy hiệu năng (cực quan trọng):**
  - **KHÔNG** đưa đồng hồ/biến >10Hz vào `ref()` Vue trên `ConquestBattleCanvas.vue` (cập nhật thẳng `textContent` DOM để tránh 24Hz VDOM diff).
  - **KHÔNG** dùng CSS `animation` vô hạn trên `background-position`/`box-shadow` hoặc `backdrop-filter: blur()` nặng ở sảnh/mobile.
  - **KHÔNG** bỏ `mp.fetchSeason()` ở `ConquestView.vue` `onMounted` (thiếu sẽ mất `<SeasonTerritoryMap v-if="mp.season">`).
  - Giữ DPR Canvas tối đa `1.5` (PC) / `1.25` (mobile), không dùng `ctx.roundRect` (crash iOS Safari) và không dùng `ctx.shadowBlur` trong vòng vẽ 60fps.
  - Giữ kiểm tra `usedPresetIds` trong `seasonWorld.service.js` để 22 vùng không bao giờ trùng cờ.
- **Socket.IO chính:** `world:updated`, `world:live_battles`, `world:live_snapshot`, `world:spectate:*`, `world:challenge:*`, `world:unified`, `world:eliminated`, `mp:packet`.

---

## 4. Trạng thái hiện tại (sau 19/12/2026)

- **Commit mới nhất (`origin/main`):** `ec9f644` — `npm.cmd run build` xanh (4.5s, 0 lỗi), Backend syntax sạch, đã push (auto-deploy Vercel + Render).
- **Tính năng đã xong:**
  - 4 tile HD 2048×2048 + sprite nét; vòng menu bám đúng tâm thành; xóa chuột phải chọn tướng cũ; phím tắt PC tùy chỉnh, vật phẩm thực tế, Tháp cung thủ.
  - Thủy Chiến riêng (gió, thủy triều, thuyền hỏa công, loại công trình đất liền phi logic).
  - Nhạc nền chiến tranh gốc + SFX chiến trận cân bằng âm lượng, không mất nhạc khi mở bảng điều quân.
  - Thế giới 22 vùng đa Map `#NN` (Tranh Bá / Bạn Bè / Đấu Luyện 4 độ khó Bot), giới hạn 3 phòng, khóa phe, ép biên giới, Thế giới sống, Chiến thư 60s, Xem trận song song realtime, tách Lịch sử map & Kỷ lục cá nhân.
  - Ngày/Đêm 4 mùa mượt + Đêm Không Trăng soi đuốc + đồng hồ lướt mượt; vá liên thông đường bộ 100%.
  - 24 mẫu cờ ánh xạ 1-1 cho 22 vùng (0 trùng) + upload cờ riêng + cắm cờ trên SVG; màu 22 vùng tươi đều; thay nhãn `1 cân 2/3` bằng **Liên Minh Thảo Phạt Bá Chủ**; bỏ 3 ô `Chế độ đấu` dư thừa.
  - **Tối ưu hiệu năng (`720c277`, `ec9f644`):** Diệt re-render Vue 24Hz trong trận, hạ DPR + bỏ `shadowBlur`, nén nền sảnh 3.15 MB PNG → 237 KB JPG, memoize `renderedRegions`, gỡ CSS animation 60fps & `backdrop-filter`, trì hoãn `preloadBattleAssets`, khôi phục `mp.fetchSeason()` hiện map ngay.

---

## 5. Vấn đề tồn đọng & Bước tiếp theo

- **Cần test thực tế sau bản vá hiệu năng (`ec9f644`):**
  1. Xác nhận độ mượt thực tế của Sảnh Đấu Tự Do & Trong Trận trên PC và mobile (iOS Safari / Android).
  2. Nếu Sảnh vẫn khựng khi nhiều trận `world:live_battles` chạy song song, kiểm tra throttle cập nhật trong `src/stores/multiplayer.store.js` và `ConquestView.vue`.
  3. Test end-to-end PvP 2 người thật trên Render + Vercel (Chiến thư 60s, Bot thủ thành khi từ chối/offline, đồng bộ cờ & đất).
  4. Rà soát cân bằng chế độ Thủy Chiến nếu người chơi yêu cầu mở rộng.

---

## 6. Danh sách bỏ qua (Skip list)

Không đọc/quét khi mở phiên mới (trừ khi tác vụ yêu cầu trực tiếp):
- `node_modules/`, `backend/node_modules/`, `dist/`, `package-lock.json`, `backend/package-lock.json`
- `audio-preview/` (script & audio thử nghiệm cục bộ)
- `public/assets/` (ảnh PNG/JPG/WebP, 4 tile 2048×2048, file âm thanh)
- `src/i18n/zh.json`, `ja.json`, `ko.json`, `es.json`, `fr.json`, `th.json`
- Toàn bộ thư mục ngoài workspace (`D:\ThaiThu\Websitemain`)


## Quy tắc an toàn khi chỉnh UI / dùng design-system
- Chỉ chỉnh CSS/style và biến màu; không sửa logic trong `<script>`, không đổi tên sự kiện (`@click`, `emit`, `v-model`) hay cấu trúc DOM đang gắn với JS.
- Không thêm CSS reset toàn cục làm ảnh hưởng các màn hình khác.
- Không đụng vào kích thước, tỉ lệ hay `z-index` của `<canvas>` và khung chứa Canvas.
- Chỉ đồng bộ cuốn chiếu từng màn hình/popup theo chỉ định, không sửa hàng loạt toàn dự án.
