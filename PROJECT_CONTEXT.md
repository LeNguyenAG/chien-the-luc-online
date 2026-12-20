# PROJECT CONTEXT — Thao Lược Đài (Chiến Thế Lực Online)

> Bản đồ ngữ cảnh cô đọng phục vụ chuyển phiên làm việc nhanh, tiết kiệm token.
> **Ràng buộc tuyệt đối:** Dự án độc lập tại `D:\ThaiThu\Game` — **KHÔNG** chỉnh sửa dự án gốc `D:\ThaiThu\Websitemain`.

---

## 1. Tổng quan & Kiến trúc

- **Tên dự án / Thương hiệu:** **Thao Lược Đài** (game chiến thuật thời gian thực Tam Quốc — Cốt truyện 24 ải, Chiến dịch tự do 22 vùng, Đấu Rank & Phòng PK realtime).
- **Frontend:** Vue 3 + Vite 7 + Pinia + Axios + `socket.io-client` + HTML5 Canvas 2D + Web Audio API + PWA (`public/manifest.json`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`).
- **Backend:** Node.js (ESM) + Express + `socket.io` + `mysql2/promise` + `bcryptjs` + `jsonwebtoken` + `nodemailer`.
- **Database:** MySQL / TiDB Cloud (auto-migrate một số cột khi khởi động server, schema gốc ở `database/schema.sql`).
- **Deploy:**
  - GitHub repo: `https://github.com/LeNguyenAG/chien-the-luc-online` (nhánh `main`).
  - Frontend: **Vercel** (tự build từ root bằng `npm run build`, cấu hình `VITE_API_URL` & `VITE_SOCKET_URL`).
  - Backend: **Render** (Blueprint `render.yaml` trỏ vào `backend/`, biến môi trường `DB_*`, `JWT_SECRET`, `CLIENT_URL`, `SMTP_*` cấu hình trên Render — không commit `.env`).
  - Database: **TiDB Cloud** (MySQL compatible).
- **Lệnh chạy & kiểm tra local (Windows PowerShell):**
  - Frontend dev: `npm.cmd run dev` | Build: `npm.cmd run build`
  - Backend dev: `cd backend; npm.cmd run dev` (hoặc `node src/index.js`) | Check syntax: `node --check backend/src/socket/index.js`

---

## 2. Bản đồ thư mục & File trọng tâm

### Auth, Hồ sơ, Avatar & Quên mật khẩu (OTP)
- `src/views/AuthView.vue` — Màn hình Đăng nhập / Đăng ký / Quên mật khẩu (OTP 6 số kèm lưu ý kiểm tra Spam) + `LanguageSwitcher`.
- `src/components/ProfileModal.vue`, `src/components/UserAvatar.vue` — Đổi avatar (nén Canvas client `<= 500KB`), đổi ngôn ngữ, xem thống kê/Rank.
- `src/stores/auth.store.js`, `src/api/axios.js` — Quản lý JWT, tự đồng bộ hồ sơ & tiến trình khi đăng nhập.
- `backend/src/routes/auth.routes.js`, `backend/src/middleware/auth.middleware.js`, `backend/src/services/mail.service.js` — Auth JWT, hash `bcryptjs`, OTP email (fallback console nếu chưa cấu hình SMTP).

### Phòng chơi, Ghép trận Rank, Bot & Socket.IO Realtime
- `backend/src/socket/index.js` — Cổng Socket.IO (`connectionStateRecovery` với `skipMiddlewares: false`, bảo vệ `socket.user?.id`), ghép trận (`mm:*`), phòng PK có/không pass (`pk:*`, `room:*`), mời bạn bè (`friend:invite`), relay `mp:packet` (throttled ~120ms, kiểm tra hợp lệ `MP_CONQUEST_CMD`), snapshot rejoin, đếm ngược 90s tự đầu hàng khi rớt mạng Online/Rank.
- `backend/src/services/matchmaking.service.js` — Hàng đợi ghép trận (Đấu đơn / Team 2–6), ưu tiên người thật cùng rank → tự lấp Bot (`is_bot = 1`), xoay vòng ngẫu nhiên 22 vùng đất chống lặp (`pickRandomMatchTheater`), lưu `activeMatches` (RAM), chốt kết quả `finalizeRankedMatch()`.
- `backend/src/services/room.service.js`, `backend/src/routes/room.routes.js`, `backend/src/routes/friend.routes.js`, `backend/src/routes/rank.routes.js`, `backend/src/routes/match.routes.js` — API phòng, bạn bè realtime, BXH, lịch sử trận (`GET /api/matches/:matchId`).
- `backend/src/scripts/seedBots.js` — Script tạo tài khoản Bot giả người thật.
- `src/stores/multiplayer.store.js`, `src/views/LobbyView.vue`, `src/views/RankedLobbyView.vue`, `src/views/FriendsView.vue`, `src/views/HistoryView.vue` — Sảnh chờ, Đấu Rank, Bạn bè realtime, BXH 4 tab & Lịch sử đấu chi tiết.

### Logic Chiến đấu, Đội hình, Tiếp tế & Mobile UX
- `src/components/ConquestBattleCanvas.vue` — Core battle loop (Canvas 2D, DPR cap mobile, cache sprite/terrain/regen, Fog of War, HUD gọn có nút ẩn/hiện, chọn thành vận lương trực tiếp trên map, Tự vận lương 4s, Khóa kho, Nâng cấp thành Lv 1–5, Rút quân, Mai phục, Doanh trại tạm, Host-authoritative sync `MP_CONQUEST_CMD` / `MP_CONQUEST_STATE`, `checkVictory()` & `cleanupFactionRemnants()`).
- `src/data/conquestEngine.js` — Dựng đồ thị thành trì 22 vùng (`buildCityTheaterGraph`), kho lúa hậu phương & mỏ trọng yếu trung tâm, giải combat/công thành/va chạm giữa đường, AI (`chooseAiConquestMove`), BFS 1 lượt (`findReachableAlliedNodes`), thời tiết & địa hình.
- `src/data/conquestRenderer.js`, `src/components/icons/canvasIcons.js` — Vẽ bản đồ, thành, thanh/huy hiệu bông lúa, lính 4 binh chủng, cờ tướng, hiệu ứng nhẹ tối ưu FPS.
- `src/components/DeployModal.vue` — Popup xuất quân (dàn ngang 2 cột trên desktop & mobile landscape, 1-tap Presets: Full Bộ/Kỵ/Cung/Cân bằng + 2 ô Custom lưu `localStorage`, chọn Tướng đi cùng).
- `src/components/SupplyModal.vue`, `src/components/MobileLandscapeGuard.vue` — Điều phối xe lương & bắt buộc xoay ngang + chặn menu chạm giữ (`contextmenu`) trên mobile.
- `src/utils/activeMatchStorage.js` — Lưu/khôi phục snapshot trận đang dở (`localStorage` + Server RAM) để Reconnect khi F5/rớt mạng.

### Chiến dịch (Campaign), Binh chủng, Nâng cấp & Cloud Sync
- `src/data/campaign.data.js`, `src/data/threeKingdomsMap.js`, `src/data/battlefieldBiomes.js` — 24 ải Cốt truyện (5 chương từ Nam Man → Trung Nguyên), ánh xạ từng ải vào vùng đất riêng (`CAMPAIGN_STAGE_THEATERS`), 22 vùng Tam Quốc.
- `src/data/warfare.data.js` — 4 binh chủng, 6 nhánh Kỹ năng Thành trì (Max Lv 20), nâng cấp Lính/Tướng (Max Lv 25, chi phí lũy tiến), kỹ năng tương tác Thời tiết/Địa hình.
- `src/data/rank.data.js` — Dùng chung FE & BE: 10 bậc Rank (Sắt → Thiên Đế, 5 sao/bậc), công thức chấm điểm `D/C/B/A/S/SS/SSS`, cộng/trừ sao & `+1★` mỗi `1000` điểm tinh anh.
- `src/stores/campaign.store.js`, `src/stores/army.store.js`, `src/views/ConquestView.vue`, `src/views/ArmyUpgradeView.vue`, `src/components/CampaignMap.vue`, `src/components/UpgradeModal.vue` — Quản lý Cốt truyện, Quân doanh & đồng bộ đa thiết bị (`backend/src/routes/player.routes.js`).

### Đa ngôn ngữ (i18n) & Database Schema
- `src/i18n/vi.json`, `src/i18n/en.json`, `src/i18n/index.js`, `src/i18n/geo.js`, `src/i18n/runtime.js` — i18n tự viết nhẹ; `geo.js` đổi tên 22 vùng & thành sang Pinyin không dấu khi chọn `en`, giữ tiếng Việt chuẩn khi chọn `vi`.
- `database/schema.sql` — Schema đầy đủ: `users`, `user_ranks`, `friendships`, `rooms`, `room_players`, `match_history` (`participants_json`, `match_summary_json`), `player_generals`, `player_units`, `player_campaign`.

---

## 3. Quy tắc & Ràng buộc nghiệp vụ bắt buộc giữ nguyên

1. **Phân tách Rank nghiêm ngặt:** CHỈ chế độ **Đấu Rank** mới được cộng/trừ sao Rank, điểm Tinh Anh và cập nhật `user_ranks`. Cốt truyện (Campaign), Chiến dịch tự do và Phòng PK thường tuyệt đối KHÔNG đụng vào Rank.
2. **Chấm hạng trận (`D/C/B/A/S/SS/SSS`):** Tính theo hiệu suất tương đối (K/D, phá pháo, tỷ lệ chiếm thành, vận lương, thời gian thắng); phe thua bị giới hạn trần hạng (không dễ đạt S/SS).
3. **Khắc chế & Cơ chế chiến thuật:**
   - Vòng khắc chế: **Cung > Kỵ > Bộ > Cung**; **Công thành** đi chậm, yếu khi đấu quân nhưng phá tường cực nhanh.
   - Quân số & lương thực lưu **cục bộ từng thành**; Tướng tử trận trong trận là **permadeath suốt trận đó**.
   - Tốc độ sản xuất lúa đã được nâng 1.5x cân bằng đều cho cả người chơi và AI; đồn trú tại Kho lúa/Trại tăng sản lượng (có trần).
4. **Quy tắc loại phe & Điều kiện thắng (`checkVictory`):**
   - Mất sạch thành trì chính thức (`tier !== 'DOANH_TRAI_TAM'`) → tự động dọn sạch `DOANH_TRAI_TAM`, xe lương, đạo mai phục, pháo mai phục, convoy chết/0 lính/đang rút lui.
   - Không còn thành chính thức và không còn convoy chiến đấu hợp lệ → lập tức loại (`eliminated = true`); còn `<= 1` phe/liên minh → kích hoạt Win ngay và đồng bộ Cloud Sync / `MP_MATCH_END`.
5. **Online/Rank Host-Authoritative:** Mọi thao tác của Guest (`MARCH`, `SUPPLY_WAGON`, `TOGGLE_SUPPLY_LOCK`, `UPGRADE_CITY`, `RECALL`, `SURRENDER`, v.v.) đi qua `MP_CONQUEST_CMD` → Server kiểm tra hợp lệ → Host thực thi và broadcast `MP_CONQUEST_STATE` (không tạo trùng cục bộ trên Guest).
6. **Hiệu năng Mobile & GPU:** Giữ giới hạn DPR Canvas, không dùng `ctx.roundRect` (gây crash iOS Safari), không dùng `shadowBlur` nặng trong vòng vẽ 60fps, luôn có chốt chặn vòng lặp cho BFS/Dijkstra, tách biến render khỏi Vue reactivity.
7. **Đa ngôn ngữ & Cloud Sync:** Mọi chuỗi UI mới phải đi qua `t('...')` ở cả `vi.json` & `en.json`. Dữ liệu server ưu tiên ghi đè `localStorage` khi đăng nhập (Cloud Sync đa thiết bị).

---

## 4. Trạng thái hiện tại & Bàn giao (Handoff)

- **Commit mới nhất trên `origin/main`:** `2067e0f` (đã build xanh Frontend `vite build` & kiểm tra cú pháp Backend).
- **Các tính năng lớn vừa hoàn thiện gần đây:**
  - `2067e0f`: Vá triệt để lỗi không kích hoạt Win (chuẩn hóa `checkVictory`, dọn tàn quân/doanh trại tạm/mai phục/xe lương, gọi `checkVictory` mọi nhánh diệt quân + định kỳ, thêm timeout 90s xử thua bỏ trận Online/Rank).
  - `a9bf7f3`: Đồng bộ Vận lương thủ công, Tự vận lương 4s, Khóa kho và Nâng cấp thành trong trận qua Socket.IO cho chế độ Đấu Rank/Online.
  - `fcfa5fe`: Sửa crash Render `socket.user.id` (`skipMiddlewares: false` + global `unhandledRejection`/`uncaughtException` guards).
  - `3c23a89` & `edcf373`: Bản đồ riêng cho đủ 24 ải Cốt truyện và xoay vòng ngẫu nhiên 22 vùng chống lặp cho Rank/PK.
  - `5edf9cf`, `93daf99`, `af849a4`, `e3acd40`: Icon PWA chuẩn iOS/Android, Cloud Sync đa thiết bị, Preset đội hình 1 chạm, Tự vận lương & Khóa kho.
- **Tồn đọng / Cần lưu ý kiểm thử thực tế:**
  - Chưa test thực tế nhiều phiên bản iPhone Safari liên tiếp sau các bản vá mới nhất (cần kiểm tra nhanh FPS cuối trận, icon Add to Home Screen, và luồng vận lương PvP 2 máy thật trên Render/Vercel).
  - Bundle JS Frontend (`dist/assets/index-*.js` ~1.13MB) có cảnh báo chunk size của Vite (không lỗi nhưng có thể tách chunk sau nếu muốn tải nhanh hơn trên 4G).
- **Ưu tiên bước tiếp theo (gợi ý):**
  1. Test thực tế end-to-end trên Vercel + Render: Đấu Rank 2 người (vận lương, tự vận lương, rớt mạng/rejoin, kết thúc trận cộng sao) và Cốt truyện (qua ải Giao Châu & đồng bộ đa thiết bị).
  2. Tối ưu tách code-splitting (`manualChunks` trong `vite.config.js`) để giảm thời gian tải lần đầu trên mobile.
  3. Cân bằng thêm độ khó AI / thưởng vàng theo phản hồi người chơi thực tế.
