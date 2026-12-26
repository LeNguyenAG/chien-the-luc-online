# PROJECT CONTEXT — Thao Lược Đài (Chiến Thế Lực Online)

> Snapshot bàn giao phiên mới (cô đọng, đọc 1 file là hiểu toàn bộ dự án, không cần quét lại repo).
> **Cấm tuyệt đối:** Không sửa dự án gốc `D:\ThaiThu\Websitemain`.

---

## 1. Tổng quan, Hạ tầng & Lệnh chạy

- **Thương hiệu:** **Thao Lược Đài** — game chiến thuật thời gian thực Tam Quốc (Chiến Dịch 24 ải / 5 chương, Thế Giới 22 vùng: Tranh Bá / Bạn Bè / Đấu Luyện 4 mức Bot, Đấu Rank 1v1/2v2/3v3, Phòng PK realtime, Thủy Chiến đang khóa chờ hoàn thiện).
- **FE:** Vue 3 + Vite 7 (`manualChunks`) + Pinia + Axios + `socket.io-client` + Canvas 2D + Web Audio API + PWA.
- **BE:** Node.js (ESM) + Express + `socket.io` + `mysql2/promise` + `bcryptjs` + `jsonwebtoken` + `nodemailer` + `compression`.
- **DB:** MySQL / TiDB Cloud (`database/schema.sql` + auto-migrate đầy đủ bảng/cột khi khởi động trong `backend/src/config/db.js`).
- **Deploy & Tài nguyên:**
  - Repo: `github.com/LeNguyenAG/chien-the-luc-online` (nhánh `main`).
  - **FE (Vercel):** `npm run build` (`VITE_API_URL`, `VITE_SOCKET_URL`).
  - **BE (Render Starter \$7/tháng — 512MB RAM, 0.5 vCPU):** `render.yaml` trỏ `backend/` (`DB_*`, `JWT_SECRET`, `CLIENT_URL`, `SMTP_*`, `GEMINI_API_KEY` hỗ trợ cả AI Studio `AIza...` & Vertex Express `AQ....`, hoặc `GROQ_API_KEY` — không commit `.env`).
- **Lệnh local (Windows PowerShell 5.1 — dùng `;` thay `&&`, dùng `npm.cmd`):**
  - FE: `npm.cmd run dev` | `npm.cmd run build`
  - BE: `cd backend; npm.cmd run dev` | `node --check <file.js>`

---

## 2. Sơ đồ file cốt lõi (đã dọn mã thừa)

### Frontend (`src/`)
- `src/App.vue` — Shell chính, reconnect banner, chiến thư PvP 25s toàn cục, toast mời chơi, lazy-load `WorldChatDrawer` (tự ẩn khi `mp.inBattle` để giữ 60fps).
- `src/styles/main.css` — CSS toàn cục đã dọn gọn (~11 KB source; `index.css` built ~48 KB), không `backdrop-filter: blur()`, không `clip-path` trên `.button`.
- `src/views/LobbyView.vue` — Sảnh chính (Chiến Dịch, Đấu Rank, Quân Doanh, Lịch Sử, Bạn Bè, Phòng PK; tab Thủy Chiến khóa `🔒 Sẽ sớm mở`).
- `src/views/ArmyUpgradeView.vue` + `src/components/HeroShowcaseModal.vue` — Quân Doanh (Tướng Chức Vụ + **Bảng Hệ Khắc Chế 4 Hệ & Thống Soái Hợp Trận** + **Thanh Hồi Hồn Dược Đường**, **Điểm Tướng Đài — Chiêu Mộ / Rương / Sự Kiện / Tủ 13 Danh Tướng Chính Sử lọc 2 hàng Phẩm Chất & Hệ có đếm động**). **Trang Xem Võ Tướng Riêng (`HeroShowcaseModal.vue`)**: chân dung phóng to + biểu đồ **Tứ Diện SVG (Võ Lực · Trí Lực · Chỉ Huy · Mị Lực 1–100)** + nút mũi tên trái/phải (`←/→`) mượt 60fps. Popup Bổ Nhiệm cố định khung chống nhảy, Hồi Hồn Đàn, Dược Đường Thương Hội, Quảng Cáo Thưởng 5s dùng `<Teleport to="body">` 60fps.
- `src/views/ConquestView.vue` — Sảnh 22 vùng đã gom nhóm gọn: chọn phạm vi mặt trận liền kề (`TOTAL_WAR` / `BORDER_1V1` / `CUSTOM` kiểm BFS), ẩn/khôi phục map, Vinh Danh Thống Nhất, Studio Đổi Cờ, xem trận live & thống kê chi tiết.
- `src/views/RankedLobbyView.vue`, `HistoryView.vue`, `FriendsView.vue`, `AuthView.vue` — Rank, Lịch sử & BXH, Bạn bè, Đăng nhập/OTP.
- `src/components/ConquestBattleCanvas.vue` — Core Canvas 2D 60fps (DPR cap `1.25/1.5`, đồng hồ DOM trực tiếp, Ngày/Đêm theo lịch âm thực tế + Đêm Không Trăng chiếu đuốc + giảm tầm bắn cung/pháo ban đêm, Chat trong trận có `isEditableElement` guard & giới hạn 50 tin, thanh công cụ mobile `touch-action: pan-x`).
- `src/components/SeasonTerritoryMap.vue` — Bản đồ SVG 22 vùng zoom/pan, memoize `renderedRegions`, cắm 22 cờ 0 trùng.
- `src/components/CampaignMap.vue` — Bản đồ Chiến Dịch 24 ải (`han-imperial-atlas-wide-v1.25.0.webp` PC / `han-imperial-atlas-v1.5.1.jpg` 237 KB mobile).
- `src/components/WorldChatDrawer.vue` — Trung tâm Giao Lưu Thiên Hạ (Thế Giới, Nhắn Riêng DM, Nhóm có đổi tên/icon/ảnh/xóa, Bạn Bè, Dịch inline, Trả lời trích dẫn, Reaction, Thu hồi 2 phút, Thẻ Chiêu Mộ kiểu Liên Quân).
- `src/data/generalsRoster.data.js` — **Nguồn chuẩn duy nhất (dùng chung FE/BE)** cho 13 võ tướng (`3 R · 4 SR · 3 SSR · 3 UR`), **4 Hệ Khắc Chế (`⚡ Xung Kích → 🏹 Mưu Lược → 🛡️ Kiên Thủ → ⚡` + `🌿 Hậu Cần`)**, 13 nội tại thực chiến nhân theo sao, quy đổi chỉ số thật vào trận, **Thống Soái Hợp Trận (Tam Tài / Tứ Tượng / Tinh Nhuệ)**, tỷ lệ gacha, bảo hiểm, sao 1★–5★, 3 ô trang bị Lv.1–10 & **Cửu Chuyển Hoàn Hồn Đan (`REVIVE_ELIXIR_META`, `HERO_REVIVE_RULES`)**.
- `src/data/conquestEngine.js`, `conquestRenderer.js`, `seasonMatchLogic.js` — Engine chiến đấu, renderer 4 tile 2048×2048 + nhãn vùng `Tên Vùng (Chủ)` vẽ nổi trên núi/thành tại tâm vùng (`resolveControllingEmpireClient`).
- `src/data/campaign.data.js`, `warfare.data.js`, `rank.data.js`, `flagPresets.js`, `battleAssetManager.js`, `threeKingdomsMap.js`, `battlefieldBiomes.js`, `warAudioEngine.js` — Dữ liệu cốt lõi. *(BẮT BUỘC GIỮ cả 3 file trong `src/offline/`: `arena.rules.js`, `season.rules.js`, `offlineBootstrap.json` vì `backend/src/` import trực tiếp `season.rules.js` & đọc `offlineBootstrap.json`!)*
- `src/stores/army.store.js`, `strategy.store.js`, `multiplayer.store.js`, `auth.store.js`, `campaign.store.js` — Pinia stores (có optimistic update khi bổ nhiệm tướng, Quan Tước, Binh Pháp Trận Đồ, Điểm Danh).

### Backend (`backend/src/`)
- `config/db.js` — Pool 25 kết nối MySQL/TiDB + auto-migrate toàn bộ bảng.
- `routes/player.routes.js` — Hồ sơ người chơi, nâng cấp tướng/lính/thành trì, **hệ thống Điểm Tướng Đài & Hồi Hồn Dược Đường** (`/heroes/claim-daily-event`, `/heroes/open-chest`, `/heroes/recruit`, `/heroes/:heroId/star-up`, `/heroes/:heroId/upgrade-gear`, `/heroes/mark-fallen`, `/heroes/:heroId/revive`, `/heroes/claim-ad-elixir`, `/generals/:role/appoint`).
- `routes/room.routes.js`, `match.routes.js`, `world.routes.js`, `auth.routes.js`, `friend.routes.js` — REST API phòng, lịch sử, thế giới, auth, bạn bè; `/api/health` có chẩn đoán LLM an toàn.
- `services/worldChat.service.js` — 34 AI personas đa ngôn ngữ (giọng nói/lối chơi/trình độ riêng), học từ chat & trận đấu (`bot_memories`), LLM Gemini (`gemini-3.5-flash`, `thinkingBudget: 0`, `maxOutputTokens: 512`, tự định tuyến AI Studio & Vertex Express `AQ.`), lưu bền vững DM & Nhóm 14 ngày trong DB (`chat_groups`, `chat_messages`), quét RAM nhàn rỗi 30m.
- `services/seasonWorld.service.js`, `worldSimulator.service.js` — Thế giới 22 vùng đa Map `#NN`, per-world mutex, phá bế tắc 3 vùng, ẩn nhãn BOT ngoài Đấu Luyện, chống loại nhầm khi đứt kết nối, bàn giao AI khi thoát.
- `services/matchmaking.service.js`, `room.service.js` — Ghép Rank chống win-trading (chặn restart phòng `RK*`/đã kết thúc, ép party ≥2 chung phe 2v2/3v3, chặn 1v1 bạn bè/lặp cặp), cache BXH 45s chống stampede.
- `socket/index.js` — Socket.IO realtime cho phòng, thế giới, chat thế giới/DM/nhóm/trong trận, `mp:packet` host-authoritative.

### Bảng Database chính (auto-migrate trong `db.js`)
- Cốt lõi: `users`, `user_ranks`, `friendships`, `matches`, `player_campaign`, `player_generals` (có cột `hero_id`), `player_units`, `rooms`, `room_players`.
- Thế giới 22 vùng: `season_worlds`, `season_world_seats`, `season_world_history`.
- Hệ thống Võ Tướng, Gacha & Sinh Tử: `player_hero_wallet` (lệnh chiêu mộ, rương, mảnh vạn năng, đá rèn, **`revive_elixirs`, `ad_revive_date`, `ad_revive_count`**, `pity_sr`, `pity_ur`, `last_event_claim_date`, `claimed_stage_rewards`), `player_heroes` (`hero_id`, `stars`, `shards`, `weapon_lv`, `armor_lv`, `relic_lv`, **`is_fallen`, `fallen_at`, `fallen_reason`**).
- Chat bền vững & AI Memory: `chat_groups`, `chat_messages` (tự dọn sau 14 ngày), `bot_memories`.

---

## 3. Các hệ thống mới nổi bật

1. **Hệ Thống 16 Danh Tướng Chính Sử (`4×4`: `4 UR · 4 SSR · 4 SR · 4 R` & `4×4` Hệ) + 2 Tướng Tập Sự Khởi Đầu:**
   - **Dàn 16 danh tướng chính sử giai đoạn khởi đầu** (chừa lại các siêu thần tướng *Lữ Bố, Triệu Vân, Quan Vũ, Trương Phi, Tào Tháo, Gia Cát Lượng, Chu Du...* cho bản mở rộng sau; giữ nguyên `hero.id` 100% tương thích DB cũ): **4 R** (`Mãn Sủng`, `Hoàng Nguyệt Anh`, `Liêu Hóa`, `Lăng Thống`), **4 SR** (`Trình Phổ` khởi đầu, `Mã Lương`, `Tôn Thượng Hương`, `Mã Đại`), **4 SSR** (`Văn Sú`, `Từ Thứ`, `Hoàng Cái`, `Lỗ Túc`), **4 UR** (`Cao Thuận`, `Thái Sử Từ`, `Giả Hủ`, `Tào Nhân`) — mỗi tướng có 1 nội tại chiến đấu riêng biệt không trùng lặp.
   - **Tướng Tập Sự & Chế Độ Tạm Quyền (`PROVISIONAL_ROLES = ['TIEN_PHONG', 'HAU_UNG']`):** Người mới chưa vượt ải vẫn có sẵn **3 tướng ra trận ngay** (`Trình Phổ` + `🔰 Hiệu Úy Tập Sự` + `🔰 Đô Bá Tập Sự`, Tướng Tập Sự không tử trận vĩnh viễn) và có thể bổ nhiệm tạm quyền bất kỳ danh tướng nào vừa chiêu mộ vào 2 ô đó ngay lập tức.
   - **Ngoại hình Tướng Di Chuyển 60fps (`conquestRenderer.js`):** Chiến mã đổi theo Hệ/Tập Sự + vòng hào quang Hệ + **Huy Hiệu Chân Dung Tròn pre-cached offscreen (`48×48`)** & bảng tên lướt mượt theo tướng trên sa trường (0 `roundRect`, 0 `shadowBlur`, 0 per-frame `clip()`).
   - **Tứ Diện Võ Tướng (1–100 + ✨ Phá Cực >100):** `Võ Lực · Trí Lực · Chỉ Huy · Mị Lực` chia đúng theo chính sử từng nhân vật, đồng bộ cả vào biểu đồ Radar SVG trên `HeroShowcaseModal.vue` lẫn công thức chiến đấu `computeGeneralBattleStats` (mọi điểm vượt 100 chuyển thành thưởng thực chiến!).
   - **Khắc Chế Vòng Tròn 4 Hệ & 13 Nội Tại Thực Chiến:** `⚡ Xung Kích ➔ 🏹 Mưu Lược ➔ 🛡️ Kiên Thủ ➔ ⚡` (`+22%` Công / `-16%` Công địch) + `🌿 Hậu Cần` (không bị khắc, đặc trị Hỏa Công / Đêm Không Trăng / Trường Chinh). Toàn bộ chỉ số `Công/Thủ/Tốc/Lãnh Đạo` (từ Cấp + Sao + 3 Trang Bị), khắc hệ, nội tại (Dập Hỏa, Phản Kỵ, Dạ Hành miễn phạt tầm bắn ban đêm, Truy Phong tháp canh, Túc Thảo) và **Thống Soái Hợp Trận** (Tứ Tượng / Tam Tài / Quân Đoàn Tinh Nhuệ `≤20đ` vs Quân Phí Nặng `>22đ`) đều chạy thật trong `conquestEngine.js`, `ConquestBattleCanvas.vue` và dự báo trực tiếp trên `DeployModal.vue`.
   - **Sinh Tử Sa Trường & 🪷 Cửu Chuyển Hoàn Hồn Đan:** Tướng tử trận (`TU_TRAN`) bị ghi nhận ngay về DB và vắng mặt ở các trận sau (đầu hàng sớm bảo toàn toàn bộ tướng còn sống; có thể thay tướng R/SR dự bị đánh tạm). Hồi sinh tại **Hồi Hồn Đàn / Dược Đường** bằng 2 cách (*Chính Tông: 1 Đan + Mảnh/Vàng* hoặc *Thuần Đan*), nhận Đan từ Quà Khởi Tạo (2 viên), Sự Kiện Hàng Ngày (+1), Rương Chiến Lợi, **Xem Quảng Cáo 3 lượt/ngày** (sẵn hook `window.__GAME_REWARDED_AD_HOOK__`), và sẵn khung gói nạp Thương Hội Dược Đường.
   - **9/13 tướng mở MIỄN PHÍ qua Chiến Dịch** (`C1_S2 → C5_S6`), **Chiêu Mộ công bằng** (`UR 4% · SSR 14% · SR 34% · R 48%`, Bảo hiểm `10` SR+/SSR & `35` UR, 70% ưu tiên tướng mới).
2. **Chiến Lược & Kinh Tế Hậu Trận:** Binh Pháp, Quân Công, Quan Tước, Trận Pháp có ràng buộc chiến thuật, Điểm Danh hàng ngày, chia thưởng hậu trận chống farm gian lận kéo dài trận.
3. **Chat Xã Hội & 34 AI Personas Thông Minh:** Chat Thế Giới (cap 100 tin), DM & Nhóm lưu DB 14 ngày, quản lý nhóm đầy đủ (đổi tên, icon/ảnh nén, xóa nhóm có hydrate DB), thẻ Chiêu Mộ (Rank / Map mới / PK), dịch inline, trích dẫn trả lời, thả cảm xúc, thu hồi 2 phút, AI nói chuyện tự nhiên theo tính cách & học từ trận đấu.
4. **Thế Giới 22 Vùng & Trận Đấu:** Phạm vi mặt trận liền kề BFS, nhãn `Tên Vùng (Chủ)` sắc nét trên đỉnh núi/thành, Đêm Không Trăng theo lịch âm thật, giảm tầm cung/pháo ban đêm, khóa Thủy Chiến (`Sẽ sớm mở`), chống win-trading ở Đấu Rank.
5. **Tối Ưu Hiệu Năng & Bảo Mật:** Đạt 0 `backdrop-filter: blur()` toàn app, xóa 155 KB CSS thừa & 2 file offline rác (`-5.534` dòng), `contain: layout style paint` trên mọi grid thẻ, popup Teleport 60fps với vòng ấn triệu hồi 0ms, hardening backend 3 đợt cho Render Starter 512MB RAM.

---

## 4. Quy ước & Ràng buộc bất biến (BẮT BUỘC GIỮ)

- **Phân tách chế độ:** Chỉ **Đấu Rank** đổi sao/`user_ranks` (cấm tự tạo phòng đấu nhau lên rank). **Đấu Luyện** là 100% Bot (chỉ hiện tag BOT ở chế độ này). **Tranh Bá / Bạn Bè** khóa phe gốc & chỉ đánh vùng giáp biên giới. **Thủy Chiến** đang khóa chờ hoàn thiện.
- **Chống hồi quy hiệu năng (cực quan trọng):**
  - **KHÔNG** đưa đồng hồ/biến >10Hz vào `ref()` Vue trên `ConquestBattleCanvas.vue` (cập nhật thẳng DOM `textContent`).
  - **KHÔNG** dùng `backdrop-filter: blur()`, `clip-path` trên nút lặp hàng loạt, `filter: grayscale/contrast` trong grid cuộn, hoặc `animation` vô hạn trên `box-shadow` / `stroke-dashoffset`.
  - **KHÔNG** bỏ `mp.fetchSeason()` ở `ConquestView.vue` `onMounted`.
  - Giữ DPR Canvas tối đa `1.5` (PC) / `1.25` (mobile), không dùng `ctx.roundRect` (crash iOS Safari) và không dùng `ctx.shadowBlur` trong vòng vẽ 60fps.
  - Mọi ảnh chân dung võ tướng mới thêm vào `public/assets/generals/` phải nén `256×256` (~15–20 KB JPEG) để không gây khựng mở bảng.
  - **Kho Avatar Võ Tướng tự động (`HERO_AVATAR_CATALOG`):** Mỗi khi tạo tướng mới trong `src/data/generalsRoster.data.js`, ảnh chân dung `portrait` của tướng đó phải đi kèm để tự động xuất hiện trong kho Avatar Hồ Sơ người chơi (mở khóa khi sở hữu tướng) và kho avatar của 34 tài khoản AI Toàn Cầu (`worldChat.service.js`).
- **Quy tắc an toàn UI:** Không đổi tên sự kiện (`@click`, `emit`, `v-model`) hoặc phá layout `<canvas>` khi chỉnh style.

---

## 5. Trạng thái hiện tại & Bước tiếp theo có thể làm

- **Trạng thái gần nhất (`origin/main`):** Đã tích hợp Hệ Khắc Chế 4 Hệ + Nội Tại Thực Chiến + Thống Soái Hợp Trận + Sinh Tử Sa Trường & Cửu Chuyển Hoàn Hồn Đan (26/12/2026) — `npm.cmd run build` xanh, `node --check` backend sạch, push & deploy Vercel + Render.
- **Ý tưởng mở rộng tiếp (khi user yêu cầu):**
  1. Vẽ thêm **3 tướng mới** (sau khi quota tạo ảnh hồi) để nâng dàn tướng lên **16 tướng tròn `4×4`** (`4 R · 4 SR · 4 SSR · 4 UR`).
  2. Hoàn thiện và mở khóa chế độ **Thủy Chiến**.
  3. Test tải thực tế PvP & Chat đa người trên Render Starter + Vercel.

---

## 6. Danh sách bỏ qua (Skip list — không quét khi mở phiên mới)

- `node_modules/`, `backend/node_modules/`, `dist/`, `package-lock.json`, `backend/package-lock.json`
- `audio-preview/`, `public/assets/` (ảnh, tile 2048×2048, âm thanh)
- `src/i18n/zh.json`, `ja.json`, `ko.json`, `es.json`, `fr.json`, `th.json`
- Toàn bộ thư mục ngoài workspace (`D:\ThaiThu\Websitemain`)
