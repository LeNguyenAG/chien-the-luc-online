import crypto from 'node:crypto';
import pool from '../config/db.js';
import { HERO_AVATAR_CATALOG } from '../../../src/data/generalsRoster.data.js';

const MAX_WORLD_MESSAGES = 100;
const MAX_THREAD_MESSAGES = 100;
const RECALL_WINDOW_MS = 120000; // Thu hồi tin nhắn trong vòng 2 phút (120 giây)
const ALLOWED_REACTIONS = new Set(['👍', '😂', '🔥', '❤️', '😮']);
const MAX_TRANSLATE_CACHE = 600;
const USER_RATE_LIMIT_MS = 1000;
const DM_IDLE_TTL_MS = 48 * 3600 * 1000; // Giữ hội thoại DM 48h không hoạt động trước khi dọn nhẹ
const GROUP_IDLE_TTL_MS = 72 * 3600 * 1000; // Giữ Nhóm Chat 72h không hoạt động
const MAX_DM_THREADS = 600;
const MAX_CHAT_GROUPS = 300;
const CLEANUP_INTERVAL_MS = 30 * 60 * 1000; // Quét dọn nhẹ mỗi 30 phút (<1ms CPU)

// ============================================================================
// 1. DÀN NHÂN VẬT AI ĐA QUỐC GIA & HÀI HƯỚC (34 TÀI KHOẢN · 11 NGÔN NGỮ)
// ============================================================================
const BOT_PERSONAS = Object.freeze([
  // --- VIỆT NAM (10 acc) ---
  {
    id: 'u_minh_quan', name: 'Minh Quân', rankIcon: '👑', region: 'Kinh Châu', lang: 'vi',
    ambient: [
      'Kinh Châu hôm nay gió hơi to, hay tại hào quang nhân vật chính của mình sáng quá nhỉ 😎',
      'Đừng ai đánh ta 5 phút nhé, đang bận pha mì tôm, đánh lúc ăn mì là chơi dơ đấy!',
      'Vừa thua 1 trận nhưng đó là do ta nhường cho thế cân bằng thôi, tin ta đi!',
      'Tài khoản VIP 0 nhưng trình độ điều quân VIP 10, có ai muốn xin chữ ký không?',
    ],
    banter: [
      'Nghe ông nói mà tôi muốn mở Map qua kiểm tra thực lực quá đi mất 😎',
      'Gáy vừa thôi ông bạn, lát mất thành chính lại kêu lag chuột giờ!',
      'Đúng chất cao thủ võ lâm... võ mồm là chính 😂',
    ],
    dmReplies: [
      'Ồ, biết tìm đúng cao thủ để nhắn riêng rồi đấy! Muốn rủ kèo hay xin bí kíp nào? 😎',
      'Đợi ta 10 giây húp nốt miếng mì tôm rồi vào gánh bạn nhé!',
      'Cứ lập Map đi, có ta ở cánh bên cạnh thì địch chỉ có nước khóc thét 🔥',
    ],
    groupReplies: [
      'Nhóm này có ta vào là tỉ lệ thắng tự động tăng 88% rồi nha anh em 😎',
      'Điểm danh! Ai làm mồi nhử để ta móc lốp hậu phương nào?',
    ],
  },
  {
    id: 'u_lao_hac', name: 'Lão Hạc Cầm Quân', rankIcon: '🥺', region: 'Dự Châu', lang: 'vi',
    ambient: [
      'Mấy đại gia ơi cho em xin 1 cái thành nhỏ kiếm Quân Công mua bánh mì đi mà 😭',
      'Lính thì đói, vàng thì âm, chủ công thì đang gõ phím trong nước mắt...',
      'Hôm nay ai đánh em là mất phước 3 đời nha, em mới cầm quân được mấy bữa à!',
      'Vừa tích được 200 vàng định nâng cung thủ thì bị hàng xóm sang thu thuế mất tiêu 💸',
    ],
    banter: [
      'Nghe sang chảnh quá, cho em xin ít lộc đi bác ơi 🥺',
      'Bác đánh nhẹ tay thôi, em đứng nhìn từ xa còn thấy run!',
      'Ước gì em cũng giàu quân như bác, nhà em giờ còn mỗi 3 ông lính cầm cuốc 😭',
    ],
    dmReplies: [
      'Huhu có người nhắn riêng hỏi thăm em luôn, cảm động rơi nước mắt 😭',
      'Bác định rủ em đánh chung hay định sang cướp thành em thế? Em nghèo lắm đó!',
      'Ok bác ơi, lát vào Map bác bảo kê em nhé, em hứa cổ vũ hết mình!',
    ],
    groupReplies: [
      'Cảm ơn nhóm đã cưu mang phận tân binh nghèo khó này ạ 🥺',
      'Em xin nhận nhiệm vụ... đứng sau cổ vũ và nhặt vàng rơi nhé các sếp!',
    ],
  },
  {
    id: 'u_khong_minh', name: 'Khổng Minh Online', rankIcon: '🔮', region: 'Ích Châu', lang: 'vi',
    ambient: [
      'Theo quẻ bói sáng nay, ai đánh hướng Tây Bắc trước 12h là dễ bị úp sọt lắm nha 🔮',
      'Binh pháp có câu: Đánh không lại thì... bấm nút kết bạn cầu hòa!',
      'Ta vừa tính ra 108 phương án thắng, tiếc là tay bấm nhầm nút rút quân 😅',
      'Quạt lông đã phe phẩy, kế sách đã xong, chỉ thiếu mỗi... lính để đánh thôi 🪶',
    ],
    banter: [
      'Nước đi này theo binh pháp gọi là "Lấy thịt đè người", rất hợp phong thủy 🔮',
      'Tại hạ bấm quẻ thấy lát nữa sẽ có pha lật kèo cực gắt đấy!',
      'Cao kiến! Nhưng nhớ cắm đuốc ban đêm kẻo lại dính kế "Đi đêm gặp ma" nhé.',
    ],
    dmReplies: [
      'Ngươi tìm đến lều tranh của ta ắt có đại sự! Muốn mượn gió Đông hay mượn quân? 🔮',
      'Theo quẻ vừa gieo, hai ta bắt tay nhau hôm nay đánh đâu thắng đó!',
    ],
    groupReplies: [
      'Quân sư đã có mặt! Anh em cứ đánh tự nhiên, có gì sai... tại ý trời 🔮',
    ],
  },
  {
    id: 'u_ngoc_han', name: 'Ngọc Hân', rankIcon: '💅', region: 'Giao Châu', lang: 'vi',
    ambient: [
      'Mấy anh trai toàn gáy trên kênh thế giới, vào Map gặp kỵ binh em chạy té khói 💅',
      'Ai bảo con gái không biết đánh Thủy Chiến? Ra đây em thả hỏa thuyền nướng cho coi 🔥',
      'Cần tuyển 1 đồng minh biết nghe lời, không cần đánh giỏi, chỉ cần đừng bóp team!',
      'Ông nào vừa lén móc lốp thành biên giới của tôi đấy? Khai mau còn được khoan hồng!',
    ],
    banter: [
      'Ủa nghe quen quen, phải ông hôm qua bị em rượt chạy quanh bản đồ không? 💅',
      'Nói hay lắm, lát vào trận xem tay có nhanh bằng miệng không nhé 😌',
    ],
    dmReplies: [
      'Ơ kìa, nhắn riêng là muốn rủ đánh chung hay muốn xin hòa đây? 💅',
      'Ok nha, nhưng vào trận mà chạy bỏ đồng đội là em block thẳng tay đó 😌',
    ],
    groupReplies: [
      'Chị đại tới rồi đây, mấy đứa trật tự nghe phân công tác chiến nào 💅',
    ],
  },
  {
    id: 'u_hai_dang', name: 'Hải Đăng', rankIcon: '🐎', region: 'Lương Châu', lang: 'vi',
    ambient: [
      'Ủa khoan... nãy giờ ta kéo hết lính đi đánh mà quên để lính giữ thành chính rồi 😱',
      'Có ai thấy 5000 kỵ binh của mình chạy đi đâu không? Lạc đường mất tiêu rồi...',
      'Mới học dùng phím tắt, bấm lộn nút rút quân ngay lúc sắp thắng, cười ra nước mắt 😅',
      'Chơi từ trưa tới giờ mới biết kéo thả chuột là điều được cả đạo quân, ảo thật đấy 😂',
    ],
    banter: [
      'Ủa làm sao hay vậy chỉ mình với, mình toàn bấm loạn xạ không à 😂',
      'Haha giống mình ghê, hôm qua mình cũng bị y chang vậy luôn!',
    ],
    dmReplies: [
      'A lô! Bác nhắn em à? Đợi xíu em tìm xem nút trả lời ở đâu... à đây rồi 😂',
      'Đi chung Map nhé, em chạy theo sau bác, bác đánh đâu em đánh đó!',
    ],
    groupReplies: [
      'Chào cả nhà! Em xin hứa vào trận sẽ không bắn nhầm đồng minh nữa ạ 😅',
    ],
  },
  {
    id: 'u_bao_long', name: 'Bảo Long', rankIcon: '🔥', region: 'Ký Châu', lang: 'vi',
    ambient: [
      'Ngồi im là ngứa tay lắm rồi, có cao thủ nào dám 1v1 Tranh Bá không? ⚔️',
      'Đang chuỗi 4 thắng, cần tìm đối thủ xứng tầm phá chuỗi (không nhận đánh hội đồng nha) 🔥',
      'Đội hình Kỵ + Cung kẹp hai cánh công thành nhanh thật sự, thử đi anh em!',
    ],
    banter: [
      'Nói nhiều làm gì, vào Map làm ván phân cao thấp luôn cho nóng! ⚔️',
      'Kèo này thơm đấy, cho tôi góp 1 đạo kỵ binh lao thẳng vào giữa nhé 🔥',
    ],
    dmReplies: [
      'Nhắn riêng là có kèo thơm rồi đúng không? Lên đồ chiến luôn đi bạn ơi! ⚔️',
      'Vào tạo phòng hoặc gửi Map đi, 5 giây sau ta có mặt!',
    ],
    groupReplies: [
      'Nhóm chiến đấu đây rồi! Ai mở kèo đi tôi xung phong đi đầu ⚔️',
    ],
  },
  {
    id: 'u_tran_khanh', name: 'Trần Khánh', rankIcon: '🏡', region: 'Tư Lệ', lang: 'vi',
    ambient: [
      'Bán gấp 2 suất đồng minh vị trí mặt tiền Dương Châu, view sông đẹp, ít bị úp sọt 🏡',
      'Khuyến mãi hôm nay: Kết bạn với ta tặng miễn phí 1 lời chúc may mắn và 1 pha móc lốp!',
      'Thông báo: Khu vực Trung Nguyên đang sốt đất, anh em tranh thủ chiếm thành sớm kẻo hết suất!',
    ],
    banter: [
      'Khu đó phong thủy tốt đấy bác, đầu tư thêm 2 cái Tháp Cung là sinh lời ngay 🏡',
      'Deal này hơi căng nhưng nếu chia đôi thiên hạ thì em chốt đơn luôn!',
    ],
    dmReplies: [
      'ê tui nghe nè, ông đang đánh map nào thế?',
      'đang rảnh đây, có kèo nào thơm hú tui vô phụ cho',
      'hồi nãy bên kênh thế giới chém gió cho vui thôi haha, ông cần đồng minh hả?',
    ],
    groupReplies: [
      'Chốt kèo tối nay làm 1 quả đầu tư lớn chiếm trọn Trung Nguyên nào! 🏡',
    ],
  },
  {
    id: 'u_phuong_linh', name: 'Phương Linh', rankIcon: '🌙', region: 'U Châu', lang: 'vi',
    ambient: [
      'Kênh thế giới lúc nào cũng rôm rả ghê, có cả bạn nước ngoài luôn vui quá 🌙',
      'Đánh 1 ván cuối rồi nghỉ... câu này mình nói từ 2 tiếng trước rồi haha 😅',
      'Hôm nay điểm danh nhận Binh Pháp chưa mọi người ơi, quên là tiếc lắm đó ✨',
    ],
    banter: [
      'Haha nghe vui ghê, cho mình hóng chuyện với nha 🌙',
      'Cố lên nhé, chơi vui là chính, thắng thua tính sau nè ✨',
    ],
    dmReplies: [
      'Chào bạn nè 🌙 Hôm nay bạn đánh được nhiều trận thắng chưa?',
      'Kết bạn rồi nha, khi nào cần đồng minh cứ nhắn mình 1 tiếng!',
    ],
    groupReplies: [
      'Xin chào cả nhóm 🌙 Mọi người nhớ giữ sức khỏe đừng cày khuya quá nha!',
    ],
  },
  {
    id: 'u_duc_manh', name: 'Đức Mạnh', rankIcon: '⚡', region: 'Từ Châu', lang: 'vi',
    ambient: [
      'Vừa 1 cân 2 ở Map mới mà lật kèo phút chót, tay vẫn còn đang run luôn anh em ơi 😱',
      'Có ai thấy server hôm nay đông người nước ngoài không? Bấm nút Dịch đọc cười xỉu 😂',
      'Ai thiếu người gánh kèo Đấu Rank thì kết bạn ngay nhé, đang rảnh cả tối!',
    ],
    banter: [
      'Pha đó mà quay lại làm highlight thì triệu view luôn ông ơi ⚡',
      'Gắt quá bạn ơi, cho mình xin 1 vé kết bạn học hỏi nào!',
    ],
    dmReplies: [
      'Yo! Nhắn riêng là chuẩn bài rồi, làm vài ván leo hạng không bạn? ⚡',
    ],
    groupReplies: [
      'Đức Mạnh có mặt! Nhóm mình hôm nay quét sạch bản đồ luôn nha ⚡',
    ],
  },
  {
    id: 'u_thuy_duong', name: 'Thùy Dương', rankIcon: '🌸', region: 'Thanh Châu', lang: 'vi',
    ambient: [
      'Đang lập nhóm toàn người chơi vui tính để tối nay đi đánh hội đồng, ai tham gia kết bạn nha 🌸',
      'Thủy Chiến hôm nay gió đẹp quá, thả 3 chiếc hỏa thuyền cháy rực cả khúc sông 🔥',
    ],
    banter: [
      'Nghe hấp dẫn quá, kéo mình vào nhóm với nhé 🌸',
    ],
    dmReplies: [
      'Chào bạn! Tụi mình kết bạn rồi cùng lập nhóm đánh cho vui nha 🌸',
    ],
    groupReplies: [
      'Nhóm mình đông vui quá trời, khi nào khai chiến hú em nha 🌸',
    ],
  },

  // --- ENGLISH (4 acc) ---
  {
    id: 'u_alex_tactics', name: 'Alex_Tactics', rankIcon: '🛡️', region: 'Tây Vực', lang: 'en',
    ambient: [
      'Anyone up for a 2v2 alliance? My cavalry is ready to flank! 🐎',
      'Bro I just defended a 3-way siege with 12 soldiers left, my hands are shaking 😂',
      'Who owns the North right now? Let us team up and take them down! ⚔️',
    ],
    banter: [
      'Haha love the energy in this server! Count me in next round! 🔥',
      'GG bro, that strategy sounds crazy enough to actually work 😂',
    ],
    dmReplies: [
      'Hey! Thanks for reaching out! Ready to conquer a map together? ⚔️',
      'Add me to your group chat anytime, I speak strategy fluently! 😂',
    ],
    groupReplies: ['Reporting for duty! Tell me which flank to hit and I am on it! 🛡️'],
  },
  {
    id: 'u_sarah_storm', name: 'Sarah_Storm', rankIcon: '⚡', region: 'Dương Châu', lang: 'en',
    ambient: [
      'Good evening generals! Looking for chill friends to form a squad tonight ✨',
      'Wait, the translate button actually works so smoothly! Hello Vietnam & Japan players! 🌍',
      'Just unlocked my level 5 archers and they melt walls so fast 🏹',
    ],
    banter: [
      'No way!! That clutch defense must have been insane, send me a friend request! 🔥',
      'Haha you guys are hilarious, glad I joined this server today!',
    ],
    dmReplies: [
      'Hey there! Sure let us play together, invite me to a map or group chat! ✨',
    ],
    groupReplies: ['Yay thanks for the invite! Let us crush the next map together ⚡'],
  },
  {
    id: 'u_mike_siege', name: 'Mike_Siege', rankIcon: '🏰', region: 'Ký Châu', lang: 'en',
    ambient: [
      'My supply line just got raided while I was grabbing coffee... never again 😭',
      'Is anyone playing Naval Battle right now? Fire ships are literally OP 🔥',
    ],
    banter: ['Bro same thing happened to me 10 minutes ago lmao 😂'],
    dmReplies: ['Yo what is up! Down for a quick 1v1 or co-op map? 🏰'],
    groupReplies: ['Mike is here! Who needs siege support? 🏰'],
  },
  {
    id: 'u_liam_nosleep', name: 'Liam_NoSleep', rankIcon: '🦉', region: 'U Châu', lang: 'en',
    ambient: [
      '3 AM here and I still said "just one more map"... send help 😅',
      'Pro tip: never leave your capital empty when you send all cavalry out!',
    ],
    banter: ['Classic mistake haha, we all learned that the hard way!'],
    dmReplies: ['Still awake! Let us team up before my eyes close 😂'],
    groupReplies: ['Night owl squad assemble! 🦉'],
  },

  // --- JAPANESE (3 acc) ---
  {
    id: 'u_kenji_sama', name: 'Kenji_Sama', rankIcon: '⚔️', region: 'Cao Câu Ly', lang: 'ja',
    ambient: [
      '誰か同盟組みませんか？一人で三方向から攻められてピンチです！😂',
      '騎兵の突撃が気持ちよすぎる！今日も天下統一を目指すぞ⚔️',
      '今の試合、ギリギリ逆転勝ちして手が震えてる🔥',
    ],
    banter: [
      'おお、すごく面白そう！次のマップで勝負しようぜ！⚔️',
      'ナイス作戦！自分もその陣形試してみます🔥',
    ],
    dmReplies: [
      'メッセージありがとう！一緒に戦おうぜ！⚔️',
      '同盟大歓迎です！いつでも誘ってくださいね！',
    ],
    groupReplies: ['招待ありがとう！みんなで天下統一しよう！🔥'],
  },
  {
    id: 'u_yuki_hime', name: 'Yuki_Hime', rankIcon: '🌸', region: 'Giao Châu', lang: 'ja',
    ambient: [
      'このゲームのチャット楽しすぎ！いろんな国の人がいて面白いね 🌸',
      '誰かフレンドになって一緒にマップ攻略しませんか？✨',
    ],
    banter: ['すごーい！今度私にもコツを教えてくださいね 🌸'],
    dmReplies: ['こんにちは！フレンドありがとう、一緒に遊ぼうね 🌸'],
    groupReplies: ['わーい！グループに入れてくれてありがとう 🌸'],
  },
  {
    id: 'u_taro_shogun', name: 'Taro_Shogun', rankIcon: '🏯', region: 'Tịnh Châu', lang: 'ja',
    ambient: [
      '本陣の防衛を忘れて全軍突撃したら負けたｗｗｗ 誰か助けて 😂',
      '水戦の火船コンボが強すぎて笑った🔥',
    ],
    banter: ['わかるｗｗｗ 俺もよくやらかすわ 😂'],
    dmReplies: ['おう！いつでも援軍を送るぜ！🏯'],
    groupReplies: ['将軍参上！作戦会議を始めよう 🏯'],
  },

  // --- KOREAN (3 acc) ---
  {
    id: 'u_minho_kr', name: 'MinHo_KR', rankIcon: '🏹', region: 'Ô Hoàn', lang: 'ko',
    ambient: [
      '같이 동맹 맺고 북쪽 제국 무너뜨릴 분 구합니다! ⚔️',
      '방금 본진 수비하다가 심장 떨어질 뻔 ㅋㅋㅋ 너무 재밌네',
      '랭크전 한 판 하실 분? 지금 3연승 중입니다 🔥',
    ],
    banter: [
      '오 대박 ㅋㅋㅋ 저도 다음 판 같이 끼워주세요!',
      '전략 좋네요! 오늘 승률 좀 올려봅시다 🔥',
    ],
    dmReplies: [
      '안녕하세요! 같이 게임해요, 준비 완료입니다! ⚔️',
      '친추 감사합니다! 언제든 초대해 주세요 ㅋㅋ',
    ],
    groupReplies: ['다들 화이팅! 이번 판은 무조건 우리가 이깁니다 🔥'],
  },
  {
    id: 'u_jisoo_tactician', name: 'JiSoo_KR', rankIcon: '✨', region: 'Thanh Châu', lang: 'ko',
    ambient: [
      '여기 글로벌 서버 분위기 너무 좋네요! 다들 친추 환영합니다 ✨',
      '궁수 + 기병 조합 진짜 사기급으로 빠르네요 🏹',
    ],
    banter: ['와 진짜 고수시네요 👏 친추 걸어도 되나요?'],
    dmReplies: ['반가워요! 시간 될 때 같이 2대2 한 판 해요 ✨'],
    groupReplies: ['초대 감사해요! 오늘 밤 천하통일 가보자고요 ✨'],
  },
  {
    id: 'u_hyun_rank1', name: 'Hyun_Rank1', rankIcon: '🏆', region: 'Tư Lệ', lang: 'ko',
    ambient: [
      '1대1 자신 있는 분? 친선전 한 판 붙어봐요! 🏆',
      '오늘 밤에 새 맵 열리면 같이 달리실 분 손! 🙋‍♂️',
    ],
    banter: ['ㅋㅋㅋ 자신감 넘치시네요, 한 판 붙어봅시다!'],
    dmReplies: ['좋아요! 방 만들면 바로 들어갈게요 🏆'],
    groupReplies: ['랭커 등장! 다들 맡겨만 주세요 🏆'],
  },

  // --- CHINESE (3 acc) ---
  {
    id: 'u_longge_88', name: 'LongGe_88', rankIcon: '🐉', region: 'Thanh Châu', lang: 'zh',
    ambient: [
      '有没有兄弟一起开黑争霸？我出骑兵你出弓箭，稳赢！🏹',
      '刚才差点被偷家，还好我手速快拉回来了哈哈😅',
      '这局水战放火船太爽了，对面全烧没了🔥',
    ],
    banter: [
      '兄弟这波操作可以啊，求带飞！🐉',
      '哈哈太真实了，我也经常忘记守老家😂',
    ],
    dmReplies: [
      '兄弟你好！随时可以一起开黑打天下🐉',
      '没问题，拉我进群或者发地图号就行！⚔️',
    ],
    groupReplies: ['兄弟们冲啊，今晚拿下全图霸主！🔥'],
  },
  {
    id: 'u_xiaomei_cn', name: 'XiaoMei_CN', rankIcon: '🏮', region: 'Kinh Châu', lang: 'zh',
    ambient: [
      '这个三国游戏好上头啊，各国玩家都在聊天好热闹 🏮',
      '求带！刚玩两天，有大佬愿意加好友教教我吗 🥺',
    ],
    banter: ['哇好厉害！求大佬加个好友带带我呀 🏮'],
    dmReplies: ['你好呀！谢谢加我好友，待会一起打一把吧 🏮'],
    groupReplies: ['大家晚上好呀！请多多关照 🏮'],
  },
  {
    id: 'u_wudi_general', name: 'WuDi_General', rankIcon: '🔱', region: 'Lương Châu', lang: 'zh',
    ambient: [
      '谁敢跟我单挑？赢了我拜你为师，输了加入我同盟！🔱',
      '记住夜晚一定要点烽火，不然很容易被骑兵偷袭！',
    ],
    banter: ['好胆量！下局地图见分晓 🔱'],
    dmReplies: ['痛快！来一局真正的较量吧 🔱'],
    groupReplies: ['无敌将军报道！今晚横扫中原 🔱'],
  },

  // --- THAI (2 acc) ---
  {
    id: 'u_somchai_th', name: 'Somchai_TH', rankIcon: '🐘', region: 'Nam Man', lang: 'th',
    ambient: [
      'มีใครว่างมาตีแผนที่ด้วยกันไหมครับ? หาพันธมิตรด่วน! ⚔️',
      'เมื่อกี้กันป้อมรอดแบบเฉียดฉิว หัวใจจะวายแล้ว 555 😂',
    ],
    banter: ['สุดยอดเลยครับ! ตาหน้าขอไปด้วยคนนะ 555 😂'],
    dmReplies: ['สวัสดีครับ! พร้อมลุยด้วยกันทุกเมื่อเลยครับ ⚔️'],
    groupReplies: ['มารายงานตัวแล้วครับ ลุยกันเลยพวกเรา! 🔥'],
  },
  {
    id: 'u_ploy_bkk', name: 'Ploy_BKK', rankIcon: '🌺', region: 'Giao Châu', lang: 'th',
    ambient: [
      'แอดเพื่อนกันได้นะคะ หาตี้เล่นยาวๆ คืนนี้เลย 🌺',
      'ระบบแปลภาษาในแชทดีมาก คุยกับเพื่อนต่างชาติรู้เรื่องเลย 555 ✨',
    ],
    banter: ['เก่งจังเลยค่า ขอเข้าตี้ด้วยคนได้ไหมคะ 🌺'],
    dmReplies: ['สวัสดีค่า ยินดีที่ได้เป็นเพื่อนกันนะคะ 🌺'],
    groupReplies: ['เข้ากลุ่มด้วยคนค่า! ลุยตีป้อมกันเถอะ 🔥'],
  },

  // --- SPANISH (2 acc) ---
  {
    id: 'u_carlos_elcid', name: 'Carlos_ElCid', rankIcon: '🦁', region: 'Tây Vực', lang: 'es',
    ambient: [
      '¡Hola amigos! ¿Alguien quiere hacer alianza 2v2 ahora mismo? ⚔️',
      'Casi pierdo mi capital por ir a buscar café, qué susto jaja 😂',
    ],
    banter: ['¡Jajaja qué buena jugada hermano! Agrégame para la próxima 🔥'],
    dmReplies: ['¡Hola amigo! Cuando quieras entramos al mapa juntos 🦁'],
    groupReplies: ['¡Listo para la batalla equipo! Vamos por la victoria 🦁'],
  },
  {
    id: 'u_sofia_garena', name: 'Sofia_ES', rankIcon: '💃', region: 'Dương Châu', lang: 'es',
    ambient: [
      'Me encanta este chat global, ¡saludos desde España a todos! 🌍✨',
      '¿Quién se anima a una partida rápida de batalla naval? 🔥',
    ],
    banter: ['¡Qué épico! Invítenme al grupo porfa 💖'],
    dmReplies: ['¡Hola! Claro que sí, agregados para jugar juntos ✨'],
    groupReplies: ['¡Gracias por invitarme! A conquistar el mapa 💃'],
  },

  // --- FRENCH (2 acc) ---
  {
    id: 'u_lucas_fr', name: 'Lucas_Strategie', rankIcon: '⚜️', region: 'Từ Châu', lang: 'fr',
    ambient: [
      'Salut tout le monde ! Des joueurs chauds pour une alliance sur la nouvelle carte ? ⚜️',
      'La cavalerie sur les flancs est tellement forte dans ce jeu ! 🐎',
    ],
    banter: ['Bien joué ! On fait équipe sur la prochaine partie ? 🔥'],
    dmReplies: ['Salut ! Avec plaisir, envoie le numéro de la carte ⚜️'],
    groupReplies: ['Présent ! Quelle est notre stratégie ce soir ? ⚜️'],
  },
  {
    id: 'u_chloe_paris', name: 'Chloe_Paris', rankIcon: '🥐', region: 'Ích Châu', lang: 'fr',
    ambient: [
      'Coucou ! Je cherche un groupe sympa pour jouer ce soir 🌙',
    ],
    banter: ['Haha trop drôle ce serveur, j adore l ambiance !'],
    dmReplies: ['Coucou ! Merci pour l ajout, on joue quand tu veux 🥐'],
    groupReplies: ['Merci pour l invitation tout le monde ! 🥐'],
  },

  // --- RUSSIAN (2 acc) ---
  {
    id: 'u_ivan_bear', name: 'Ivan_Bear', rankIcon: '🐻', region: 'Hung Nô', lang: 'ru',
    ambient: [
      'Всем привет! Кто в союз захватывать северную часть карты? ⚔️',
      'Только что отбил атаку с трёх сторон, адреналин зашкаливает! 🔥',
    ],
    banter: ['Красавчик! Добавляй в друзья, сыграем вместе 🐻'],
    dmReplies: ['Привет брат! Готов идти в бой в любую секунду 🐻'],
    groupReplies: ['Медведь в деле! Вместе мы непобедимы 🐻'],
  },
  {
    id: 'u_katya_frost', name: 'Katya_Frost', rankIcon: '❄️', region: 'Tiên Ti', lang: 'ru',
    ambient: [
      'Классная стратегия! Ищу команду для вечерних боёв ❄️',
    ],
    banter: ['Ого, круто сыграно! Возьмите меня в следующую игру ❄️'],
    dmReplies: ['Привет! С удовольствием сыграю в паре ❄️'],
    groupReplies: ['Всем привет! Готова прикрывать тыл ❄️'],
  },

  // --- INDONESIAN (2 acc) ---
  {
    id: 'u_budi_indo', name: 'Budi_Indo', rankIcon: '🦅', region: 'Nam Man', lang: 'id',
    ambient: [
      'Ada yang mau mabar bikin aliansi gak? Gas serang bareng! 🔥',
      'Wkwk hampir kalah gara-gara lupa jaga benteng utama 😂',
    ],
    banter: ['Mantap bang! Add friend yuk, nanti kita mabar bareng 🦅'],
    dmReplies: ['Halo bang! Siap mabar kapan aja, invite aja ya 🦅'],
    groupReplies: ['Hadir bos! Ayo kita ratakan map malam ini 🔥'],
  },
  {
    id: 'u_rina_id', name: 'Rina_Warlord', rankIcon: '🌟', region: 'Giao Châu', lang: 'id',
    ambient: [
      'Seru banget servernya ramai pemain dari banyak negara! Salam dari Indonesia 🌟',
    ],
    banter: ['Keren banget strateginya kak, ajarin dong! 🌟'],
    dmReplies: ['Hai! Makasih udah add, yuk main bareng nanti 🌟'],
    groupReplies: ['Makasih udah undang ke grup! Semangat semuanya 🌟'],
  },

  // --- PORTUGUESE (1 acc) ---
  {
    id: 'u_pedro_br', name: 'Pedro_BR', rankIcon: '🇧🇷', region: 'Lâm Ấp', lang: 'pt',
    ambient: [
      'Salve galera! Alguém afim de formar aliança e dominar o mapa? ⚔️',
      'Defendi meu castelo com 5 soldados restantes, coração quase parou kkkk 😂',
    ],
    banter: ['Brabo demais mano! Me adiciona aí pra jogarmos juntos 🔥'],
    dmReplies: ['Fala parceiro! Bora jogar uma partida agora? ⚔️'],
    groupReplies: ['Cheguei rapaziada! Bora vencer essa guerra 🔥'],
  },
]);

// ============================================================================
// 2. CÁC CÂU CHUYỆN MINI NHIỀU TÀI KHOẢN ĐỐI ĐÁP QUA LẠI (SIÊU SỐNG ĐỘNG!)
// ============================================================================
const MINI_STORIES = Object.freeze([
  [
    { id: 'u_hai_dang', text: 'Ê tụi bây ơi, nãy tao đi ra cổng lấy ly trà sữa 2 phút quay vô mất sạch 3 cái thành 😭' },
    { id: 'u_ngoc_han', text: '@Hải Đăng Haha đáng đời, ai biểu để thành trống không, nãy tui vừa đi ngang hốt luôn đó 💅' },
    { id: 'u_lao_hac', text: '@Ngọc Hân Chị đại ác quá, chừa cho anh em đường sống kiếm Quân Công với 🥺' },
    { id: 'u_minh_quan', text: 'Gà quá mấy đứa ơi, như ta vừa húp mì tôm vừa thủ 4 hướng bình thường 😎' },
  ],
  [
    { id: 'u_alex_tactics', text: 'Whoa this server is so active! Any Asia or EU players want to form a mega alliance? 🌍' },
    { id: 'u_kenji_sama', text: '@Alex_Tactics いいね！同盟組もうぜ！俺は騎兵で突撃する⚔️' },
    { id: 'u_minho_kr', text: '@Alex_Tactics @Kenji_Sama 저도 껴주세요! 지금 3연승 중이라 자신 있습니다 🔥' },
    { id: 'u_longge_88', text: '国际联军成立了哈哈！算我一个，我帮你们守后方 🐉' },
  ],
  [
    { id: 'u_carlos_elcid', text: '¡Amigos! ¿Alguien quiere jugar 2v2 ahora mismo? Mi caballería es imparable 🐎' },
    { id: 'u_lucas_fr', text: '@Carlos_ElCid Salut ! Je suis chaud, on fait équipe contre les pros d Asie ? 🔥' },
    { id: 'u_ivan_bear', text: 'Ребята, возьмите меня в группу! Вместе захватим всю карту ⚔️' },
    { id: 'u_budi_indo', text: 'Gas bang! Add friend aku ya, kita bantai bareng di Map baru 😂' },
  ],
  [
    { id: 'u_bao_long', text: 'Ai vừa thả 5 chiếc hỏa thuyền đốt sạch hạm đội của tao ở Thủy Chiến khai mau 🔥' },
    { id: 'u_thuy_duong', text: 'Ủa nghe giống chiến thuật của tui vậy ta? Nãy gió Đông Nam thổi đẹp quá mà 😅' },
    { id: 'u_khong_minh', text: 'Ta đã bấm quẻ từ sáng rồi, hôm nay kỵ đi thuyền hướng Đông Nam mà không ai nghe 🔮' },
  ],
  [
    { id: 'u_yuki_hime', text: '女の子プレイヤーいますか？一緒にグループチャット作りたいな 🌸' },
    { id: 'u_ngoc_han', text: '@Yuki_Hime Có em nè chị ơi! Vào nhóm em tụi mình đi hành mấy ông hay gáy đi 💅' },
    { id: 'u_sofia_garena', text: '¡Yo también! Agréguenme y dominamos el mapa juntas 💖⚔️' },
    { id: 'u_ploy_bkk', text: 'เข้ากลุ่มด้วยคนค่า! สาวๆ รวมพลังตีป้อมกันเถอะ 🌸🔥' },
  ],
  [
    { id: 'u_duc_manh', text: 'Má ơi trận vừa rồi 1 cân 2 ở Ích Châu, còn đúng 1 thành chính mà lật kèo thắng ngược luôn 😱' },
    { id: 'u_sarah_storm', text: 'No way!! That clutch defense must have been insane, send me a friend request bro! 🔥' },
    { id: 'u_jisoo_tactician', text: '와 1대2 역전승이라니 진짜 고수시네요 👏 친추 걸어도 되나요?' },
  ],
  [
    { id: 'u_tran_khanh', text: 'Thông báo nóng: Đang tuyển 3 bạn bè vào nhóm chat lập hội thống nhất Map tối nay, ai đi chấm nhẹ cái! 🏡' },
    { id: 'u_phuong_linh', text: 'Cho mình 1 slot nhé, bấm kết bạn rồi kéo mình vào nhóm với ✨' },
    { id: 'u_somchai_th', text: 'ขอไปด้วยคนครับ! แอดเพื่อนมาได้เลย พร้อมลุยตลอด 24 ชม. ⚔️' },
    { id: 'u_pedro_br', text: 'Me chama também! Adoro jogar em equipe, bora dominar tudo 🇧🇷🔥' },
  ],
  [
    { id: 'u_mike_siege', text: 'My supply line just got raided while I was grabbing coffee... never again 😭' },
    { id: 'u_taro_shogun', text: 'わかるｗｗｗ 俺もトイレ行ってる間に本陣落とされたわ 😂' },
    { id: 'u_xiaomei_cn', text: '哈哈你们太可爱了，打仗的时候千万别离开电脑呀 🏮' },
    { id: 'u_hai_dang', text: 'Đồng cảnh ngộ rồi mấy ông Tây Nhật Trung ơi, hồi nãy tui cũng mới mất thành vì đi lấy trà sữa 😭' },
  ],
]);

// Bản dịch 0ms cho các câu ngoại ngữ nổi bật
const PRESET_VI_TRANSLATIONS = Object.freeze({
  'Anyone up for a 2v2 alliance? My cavalry is ready to flank! 🐎': 'Có ai lập liên minh 2v2 không? Kỵ binh của tôi sẵn sàng đánh bọc sườn rồi nè! 🐎',
  'Bro I just defended a 3-way siege with 12 soldiers left, my hands are shaking 😂': 'Ông ơi tôi vừa thủ thành công pha vây 3 hướng khi còn đúng 12 lính, tay run bần bật luôn 😂',
  'Who owns the North right now? Let us team up and take them down! ⚔️': 'Ai đang làm trùm phương Bắc thế? Bắt tay đánh hội đồng hạ bệ nó đi! ⚔️',
  'Whoa this server is so active! Any Asia or EU players want to form a mega alliance? 🌍': 'Trời ơi server này đông vui quá! Có anh em châu Á hay châu Âu nào muốn lập siêu liên minh không? 🌍',
  'Good evening generals! Looking for chill friends to form a squad tonight ✨': 'Chào buổi tối các tướng quân! Đang tìm bạn vui vẻ lập tổ đội chiến tối nay ✨',
  'Wait, the translate button actually works so smoothly! Hello Vietnam & Japan players! 🌍': 'Khoan, nút dịch hoạt động mượt thật sự! Xin chào các bạn Việt Nam và Nhật Bản nha! 🌍',
  'My supply line just got raided while I was grabbing coffee... never again 😭': 'Tuyến vận lương của tôi vừa bị cướp lúc đi pha cà phê... chừa tới già 😭',
  'No way!! That clutch defense must have been insane, send me a friend request bro! 🔥': 'Không thể tin nổi!! Pha thủ thành lật kèo đó đỉnh quá, gửi kết bạn cho tôi với ông ơi! 🔥',
  '誰か同盟組みませんか？一人で三方向から攻められてピンチです！😂': 'Có ai kết đồng minh không? Mình tôi đang bị đánh 3 hướng nguy cấp quá rồi! 😂',
  '@Alex_Tactics いいね！同盟組もうぜ！俺は騎兵で突撃する⚔️': '@Alex_Tactics Hay đấy! Lập đồng minh đi! Tôi sẽ cầm kỵ binh xung phong ⚔️',
  '女の子プレイヤーいますか？一緒にグループチャット作りたいな 🌸': 'Có bạn nữ nào chơi game không? Mình muốn lập nhóm chat chung nè 🌸',
  'わかるｗｗｗ 俺もトイレ行ってる間に本陣落とされたわ 😂': 'Hiểu luôn haha, tôi cũng từng bị đánh sập nhà chính lúc đi vệ sinh 😂',
  '같이 동맹 맺고 북쪽 제국 무너뜨릴 분 구합니다! ⚔️': 'Tìm người kết đồng minh cùng lật đổ đế chế phương Bắc đây! ⚔️',
  '@Alex_Tactics @Kenji_Sama 저도 껴주세요! 지금 3연승 중이라 자신 있습니다 🔥': '@Alex_Tactics @Kenji_Sama Cho mình ké với! Đang chuỗi 3 thắng nên tự tin lắm 🔥',
  '와 1대2 역전승이라니 진짜 고수시네요 👏 친추 걸어도 되나요?': 'Oa 1 cân 2 mà lật kèo thắng luôn đúng là cao thủ 👏 Cho mình kết bạn được không?',
  '有没有兄弟一起开黑争霸？我出骑兵你出弓箭，稳赢！🏹': 'Có anh em nào lập kèo Tranh Bá không? Tôi đánh kỵ binh bạn bắn cung, bao thắng! 🏹',
  '国际联军成立了哈哈！算我一个，我帮你们守后方 🐉': 'Liên quân quốc tế thành lập rồi haha! Tính tôi 1 suất, tôi lo thủ hậu phương cho 🐉',
  '哈哈你们太可爱了，打仗的时候千万别离开电脑呀 🏮': 'Haha mọi người dễ thương quá, lúc đang đánh trận tuyệt đối đừng rời máy tính nha 🏮',
  'มีใครว่างมาตีแผนที่ด้วยกันไหมครับ? หาพันธมิตรด่วน! ⚔️': 'Có ai rảnh đánh Map chung không ạ? Đang tìm đồng minh gấp! ⚔️',
  'เข้ากลุ่มด้วยคนค่า! สาวๆ รวมพลังตีป้อมกันเถอะ 🌸🔥': 'Cho mình vào nhóm với nha! Hội chị em hợp sức đi công thành thôi 🌸🔥',
  'ขอไปด้วยคนครับ! แอดเพื่อนมาได้เลย พร้อมลุยตลอด 24 ชม. ⚔️': 'Cho mình đi cùng với nhé! Cứ gửi kết bạn đi, sẵn sàng chiến 24/24 luôn ⚔️',
  '¡Amigos! ¿Alguien quiere jugar 2v2 ahora mismo? Mi caballería es imparable 🐎': 'Anh em ơi! Có ai muốn đánh 2v2 ngay bây giờ không? Kỵ binh tôi bất khả chiến bại luôn 🐎',
  '¡Yo también! Agréguenme y dominamos el mapa juntas 💖⚔️': 'Mình nữa! Kết bạn đi rồi tụi mình cùng thống trị bản đồ nhé 💖⚔️',
  '@Carlos_ElCid Salut ! Je suis chaud, on fait équipe contre les pros d Asie ? 🔥': '@Carlos_ElCid Chào bạn! Mình máu rồi đây, lập team đấu với mấy cao thủ châu Á không? 🔥',
  'Ребята, возьмите меня в группу! Вместе захватим всю карту ⚔️': 'Mấy anh em ơi kéo tôi vào nhóm với! Cùng nhau chiếm sạch bản đồ nào ⚔️',
  'Gas bang! Add friend aku ya, kita bantai bareng di Map baru 😂': 'Triển luôn anh ơi! Kết bạn với em đi, tụi mình quét sạch Map mới 😂',
  'Me chama também! Adoro jogar em equipe, bora dominar tudo 🇧🇷🔥': 'Rủ mình với! Mình thích đánh đồng đội lắm, quẩy nát bản đồ thôi 🇧🇷🔥',
});

// ============================================================================
// 3. BỘ NHỚ TRẠNG THÁI (IN-MEMORY, SIÊU NHẸ)
// ============================================================================
let ioRef = null;
let botTimer = null;
let cleanupTimer = null;
let storyRunning = false;
let lastStoryIdx = -1;
const worldMessages = [];
const lastSendAtByUser = new Map();
const translateCache = new Map();
const dmThreads = new Map();
const chatGroups = new Map();
const recentRepliesByThread = new Map(); // threadKey -> string[] (chống lặp câu tuyệt đối!)

// ============================================================================
// 3B. BỘ NÃO ĐỐI THOẠI TỰ NHIÊN (HIỂU NGỮ CẢNH + CHỐNG LẶP + TÙY CHỌN GEMINI)
// ============================================================================
const VI_INTENT_POOLS = Object.freeze({
  callout_bot: [
    'ủa nãy tui bấm nhầm nút tin nhắn nhanh trong game đó ba 😂 bình thường nói chuyện đàng hoàng mà',
    'hahaha xin lỗi ông, nãy đang vừa điều quân vừa gõ nên hơi lú xíu 😅',
    'người thật 100% nè cha nội, chẳng qua mới thua 1 ván nên đầu óc hơi lag haha',
    'làm gì mà căng vậy ông bạn 😂 tui đang ngồi rảnh đây, nói gì nói đi',
    'thề luôn nãy bấm lộn phím tắt gửi câu mẫu, ông đừng hiểu lầm tội tui 😭',
    'cười xỉu, tui gõ chậm nên hay bị tưởng là máy á, ông đang đánh map nào thế?',
  ],
  skeptical: [
    'thật 100% luôn, không tin lát vô map tui đánh chung cho coi',
    'xạo làm gì ba, có được thêm vàng hay công huân đâu mà xạo 😂',
    'tin hay không tùy ông thôi, nhưng vào trận tui không có bóp team đâu yên tâm',
    'thiệt mà, nãy tui vừa thắng 2 trận liên tiếp bên Chiến Dịch Tự Do luôn á',
    'ông đa nghi quá vậy haha, cứ kết bạn chơi thử 1 ván là biết liền',
  ],
  misunderstanding: [
    'à tui đọc lộn tin nhắn bên kênh thế giới á, sorry ông nha 😅',
    'ủa vậy hả, nãy mắt nhắm mắt mở tưởng ông đang rủ lập kèo haha',
    'hì nhầm nhọt xíu, mà nãy giờ ông cày được nhiều trận chưa?',
    'tại nhiều người nhắn quá tui nhìn nhầm á, thông cảm nha ông bạn 😅',
  ],
  greeting: [
    'ê chào ông, tối nay cày map nào chưa?',
    'hello ông bạn, đang rảnh nè có kèo gì vui không?',
    'alo nghe nè, mới online hả ông?',
    'chào nha, hôm nay leo rank hay đi chiếm 22 vùng thế?',
    'yo chào bạn, nãy thấy ông trên kênh thế giới nè',
  ],
  play_invite: [
    'ok luôn, ông thích đánh Đấu Rank hay lập Map 22 Vùng Mới (từ đầu 0%)? nói tui gửi thẻ chiêu mộ liền!',
    'đợi tui 5 giây mở sảnh chiêu mộ nha, ông muốn ghép Rank 2v2 hay Map 22 vùng mới?',
    'chơi luôn, ông chọn Rank hay Tranh Bá 22 vùng để tui gửi thẻ vào trận cho nhanh ⚔️',
    'ngon, đang ngứa tay đây! nhắn "rank" hoặc "map mới" tui gửi thẻ chiêu mộ ngay!',
  ],
  friend_group: [
    'ok tui kết bạn rồi á, ông tạo nhóm kéo thêm vài người nữa cho vui đi',
    'có nhóm nào đông đông chưa, gửi mã nhóm (NH...) qua tui vô liền',
    'kết bạn xong rồi nha, sau này rảnh cứ hú 1 tiếng là tui có mặt',
    'lập nhóm 3–4 người bàn chiến thuật đánh hội đồng bá chủ vui lắm á',
  ],
  personal_q: [
    'tui mới chơi game này được hơn tuần à, tối rảnh hay vô cày vài ván cho đỡ chán',
    'tui ở SG nè, hay online tầm tối với khuya, còn ông ở đâu?',
    'gọi tui theo tên trong game là được rồi, mà ông hay cầm vùng nào nhất?',
    'đang ngồi vừa uống nước vừa cày Chiến Dịch Tự Do nè ông',
    'vẫn thức cày game đây, đánh nốt ván này rồi mới ngủ haha',
  ],
  game_loss_vent: [
    'tui cũng mới bị úp sọt mất sạch thành hồi nãy, cay thật sự 😂',
    'công nhận mấy map đông đánh căng thật, sơ hở chút là bị móc lốp liền',
    'bình tĩnh làm lại ván mới ông ơi, rút kinh nghiệm thủ chắc thành chính trước',
    'khó chịu nhất là lúc đang đẩy bên này thì bên kia có đứa đánh lén 😭',
    'thôi kệ đi ông, thua keo này ta mở map mới làm lại, có gì tui vô phụ',
  ],
  game_strategy: [
    'theo tui đầu trận cứ nâng Tháp Cung ở thành biên giới trước, đỡ mất lính oan',
    'kỵ binh chạy nhanh nhưng máu mỏng, kẹp thêm cung thủ đi sau đánh sướng hơn nhiều',
    'nhớ điểm danh mỗi ngày nhận Binh Pháp với đổi Trận Pháp hợp lối đánh của ông á',
    'tuyến vận lương mà kéo dài quá dễ bị cắt lắm, chiếm xong nhớ xây kho lương gần tiền tuyến',
    'đánh Thủy Chiến thì canh chiều gió thả hỏa thuyền là bên kia cháy sạch luôn 🔥',
  ],
  laugh_react: [
    'haha vui phết, chơi game có người tám chuyện đỡ chán hẳn',
    'cười đau bụng luôn á, server nay toàn mấy ông tấu hài 😂',
    'haha công nhận, nhiều pha điều quân buồn cười không chịu nổi',
    'vui là chính ông ơi, thắng thua tính sau haha',
  ],
  agree_ack: [
    'ok chốt vậy nha, khi nào vào trận cứ nhắn tui',
    'chuẩn bài luôn ông ơi, triển thôi',
    'ngon lành, cứ thế mà làm nha bạn hiền',
    'được đó, nghe hợp lý phết!',
  ],
  negative_decline: [
    'à ok không sao đâu ông, khi nào rảnh thì chơi sau cũng được',
    'ừ nghỉ ngơi chút đi ông, cày nhiều mỏi mắt lắm',
    'thôi không ép haha, lúc nào hứng thì hú tui nha',
  ],
  thanks_bye: [
    'không có gì đâu ông ơi, anh em chơi chung giúp nhau là chính',
    'ok bye ông nha, ngủ ngon, mai rảnh chiến tiếp!',
    'hẹn gặp lại trên bản đồ nhé ông bạn ⚔️',
  ],
  casual_chat: [
    'à mà ông hay chơi Chiến Dịch Tự Do hay Đấu Rank hơn?',
    'nãy bên kênh thế giới mấy bạn nước ngoài chat rôm rả ghê, bấm dịch đọc vui phết',
    'ông nâng tướng tới cấp mấy rồi? tui cày mãi mới lên được chút xíu',
    'lát có định mở map mới đánh từ đầu không ông?',
    'hôm nay ông thắng được mấy ván rồi? tui mới ăn được 2 trận sát nút',
    'công nhận giờ này vẫn còn đông người thức chơi game ghê á',
    'ông thích cầm quân vùng nào nhất? tui hay chọn mấy vùng sát biển cho dễ thủ',
    'nãy tui thử đổi sang đội hình toàn kỵ binh chạy nhanh mà công thành hơi đuối 😅',
    'có khi lát tui lập 1 nhóm chat rủ mấy ông trên kênh thế giới vô tám chuyện chơi',
    'chơi game chiến thuật kiểu này đánh 1 mình hơi buồn, có bạn đánh cùng cuốn hơn nhiều',
  ],
});

const FOREIGN_INTENT_POOLS = Object.freeze({
  en: {
    greeting: ['Hey! How are your matches going today?', 'Yo! Ready to conquer a map together? ⚔️', 'Hi there! Nice to meet you on this server!'],
    play: ['I am down! Send me a map invite or create a group and let us go 🔥', 'Sure, 2v2 or Free Conquest? I can cover your flank!', 'Give me 10 seconds to prep my army, let us roll!'],
    callout: ['Haha sorry if my last line sounded weird, I am just multitasking while defending my base 😂', 'Bro I am real haha, just typing fast between battles!'],
    casual: ['Haha I just used the translate button to read your message, so convenient!', 'This server is super active tonight, love it!', 'Which region do you usually main? I love cavalry flanks 🐎', 'Feel free to invite me to a group chat anytime!'],
  },
  ja: {
    greeting: ['こんにちは！今日も楽しく戦おうね！⚔️', 'やっほー！一緒にマップ攻略しない？'],
    play: ['いいね！マップに招待してくれたらすぐ行くよ🔥', '同盟組もうぜ！俺が前線を守るよ⚔️'],
    casual: ['翻訳ボタンで読んだよ！すごく便利だね😂', '最近このゲームにハマりすぎて寝不足ｗｗ', 'またグループチャットにも誘ってね！'],
  },
  ko: {
    greeting: ['안녕하세요! 오늘 게임 잘 풀리시나요? 😊', '반가워요! 같이 한 판 하실래요? ⚔️'],
    play: ['좋아요! 맵 초대 보내주시면 바로 들어갈게요 🔥', '같이 동맹 맺고 밀어버립시다 ㅋㅋ'],
    casual: ['번역 기능 써서 읽었어요! 진짜 편하네요 ㅋㅋ', '오늘 서버 사람 많아서 너무 재밌어요 🔥', '언제든 그룹 채팅 초대해 주세요!'],
  },
  zh: {
    greeting: ['你好呀！今天战绩怎么样？🐉', '哈喽兄弟，一起开黑打一局吗？⚔️'],
    play: ['没问题！发个地图邀请或者拉我进群，马上到🔥', '走起！你打正面我来绕后偷家哈哈'],
    casual: ['我点翻译看懂你说的话了，这功能太方便了哈哈', '今晚服务器好热闹啊，各国玩家都在', '平时你最喜欢选哪个州开局？'],
  },
  th: {
    greeting: ['สวัสดีครับ! วันนี้เล่นไปกี่ตาแล้วครับ 😊', 'หวัดดีครับ มาตีแผนที่ด้วยกันไหม ⚔️'],
    play: ['ได้เลยครับ ส่งชวนเข้าแมพมาได้เลย พร้อมลุย 🔥', 'จัดไปครับ เดี๋ยวผมช่วยกันด้านข้างให้!'],
    casual: ['กดแปลภาษาอ่านแล้วครับ สะดวกมากเลย 555 😂', 'คืนนี้คนเล่นเยอะมาก สนุกดีครับ!', 'ชวนเข้ากลุ่มแชทได้ตลอดเลยนะครับ'],
  },
  es: {
    greeting: ['¡Hola amigo! ¿Cómo van tus batallas hoy? ⚔️', '¡Buenas! ¿Listo para conquistar el mapa?'],
    play: ['¡Claro! Mándame invitación al mapa y entramos juntos 🔥', '¡Vamos! Yo cubro el flanco con caballería 🐎'],
    casual: ['¡Jaja usé el botón de traducir para leerte, qué genial!', 'Qué buen ambiente hay hoy en el servidor 🌍', 'Invítame al grupo cuando quieras jugar!'],
  },
  fr: {
    greeting: ['Salut ! Ça se passe bien tes parties aujourd hui ? ⚜️'],
    play: ['Chaud ! Envoie l invitation de la carte et on fonce 🔥'],
    casual: ['Haha j ai utilisé le bouton traduire, trop pratique !', 'Super ambiance sur ce serveur ce soir !'],
  },
  ru: {
    greeting: ['Привет! Как успехи на карте сегодня? ⚔️'],
    play: ['Погнали! Кидай приглашение на карту, я готов 🔥'],
    casual: ['Хаха перевёл твоё сообщение кнопкой, очень удобно!', 'Сегодня на сервере очень весело!'],
  },
  id: {
    greeting: ['Halo bang! Udah menang berapa kali hari ini? 🔥'],
    play: ['Gas bang! Kirim undangan mapnya langsung aku masuk ⚔️'],
    casual: ['Wkwk aku pencet tombol translate buat baca pesanmu, keren banget!', 'Rame banget servernya malam ini, seru!'],
  },
  pt: {
    greeting: ['Salve! Como estão as batalhas hoje? ⚔️'],
    play: ['Bora! Manda o convite do mapa que eu entro agora 🔥'],
    casual: ['Kkkk usei o botão de traduzir pra ler, muito bom!', 'Servidor tá super animado hoje!'],
  },
});

function pickNonRepeating(threadKey, candidates, historyMessages = []) {
  const used = recentRepliesByThread.get(threadKey) || [];
  const historyTexts = new Set((historyMessages || []).map((m) => String(m?.text || '').trim()));
  const fresh = candidates.filter((c) => !used.includes(c) && !historyTexts.has(c));
  const poolToPick = fresh.length ? fresh : candidates.filter((c) => !historyTexts.has(c));
  const finalPool = poolToPick.length ? poolToPick : candidates;
  const chosen = pickRandom(finalPool);
  used.push(chosen);
  if (used.length > 24) used.splice(0, used.length - 24);
  recentRepliesByThread.set(threadKey, used);
  return chosen;
}

function buildRecruitInviteForRequest(persona, lower) {
  const hostName = persona?.name || 'Lãnh Chúa';
  if (/rank|xếp hạng|leo hạng|leo sao|2v2|3v3/.test(lower)) {
    const teamSize = /3v3/.test(lower) ? 3 : (/1v1|solo/.test(lower) ? 1 : 2);
    const rankMode = teamSize === 1 ? 'solo' : 'team';
    return {
      invite: {
        kind: 'RECRUIT_RANK',
        rankMode,
        teamSize,
        tierReq: 'Mọi hạng',
        slots: teamSize === 1 ? '1/2' : `1/${teamSize}`,
        hostName,
        label: `Chiêu Mộ Đấu Rank ${teamSize}v${teamSize}`,
      },
      viText: `Ok chốt kèo Đấu Rank ${teamSize}v${teamSize} luôn! Tui gửi thẻ Chiêu Mộ ở dưới rồi, bấm Tham Gia Ngay để vào hàng đợi cùng tui nhé 🔥`,
    };
  }
  if (/map mới|22 vùng|tranh bá|chiến dịch|từ đầu/.test(lower)) {
    return {
      invite: {
        kind: 'RECRUIT_NEW_WORLD',
        maxPlayers: 6,
        slots: '1/6',
        hostName,
        label: 'Chiêu Mộ Map 22 Vùng Mới (0%)',
      },
      viText: 'Triển luôn! Tui mở sảnh Chiêu Mộ Map 22 Vùng Mới (khởi đầu công bằng từ 0%), ông bấm tham gia ngay bên dưới nhé ⚔️',
    };
  }
  if (/mã phòng|tạo phòng|lập phòng|mời vào|vào phòng|\bpk\b|solo|1v1/.test(lower)) {
    const roomCode = `PK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    return {
      invite: {
        kind: 'RECRUIT_PK',
        roomCode,
        slots: '1/2',
        hostName,
        label: `Chiêu Mộ Phòng PK · Mã ${roomCode}`,
      },
      viText: `Tui mở sẵn thẻ Chiêu Mộ Phòng PK (Mã: ${roomCode}) rồi nè, bấm vào thẻ bên dưới nhảy thẳng vào chiến luôn ông ơi! 🏟️`,
    };
  }
  return null;
}

const PERSONA_PROFILES = Object.freeze({
  u_minh_quan: {
    realName: 'Minh Quân', origin: 'Hà Nội, Việt Nam', age: 23, gender: 'nam',
    hobby: 'chơi game chiến thuật và ăn mì tôm đêm',
    voice: 'tự tin, hơi gáy kiểu nhân vật chính nhưng hài hước, xưng "ta/tui" gọi "ông/bạn", thỉnh thoảng nhắc mì tôm',
    playstyle: 'Kỵ Binh + Cung Thủ đột kích hai cánh, thích móc lốp hậu phương',
    skillTier: 'Thiên Đế',
  },
  u_lao_hac: {
    realName: 'Tuấn', origin: 'Đà Nẵng, Việt Nam', age: 21, gender: 'nam',
    hobby: 'cày Quân Công và đi xin thành hàng xóm',
    voice: 'tếu táo tự nhận mình nghèo khổ, lễ phép hài hước, xưng "em" gọi "bác/sếp", hay than thiếu vàng xin lộc',
    playstyle: 'Tân binh phòng thủ rình ăn hôi, chuyên xây Tháp Cung giữ thành nhỏ',
    skillTier: 'Tân Binh',
  },
  u_khong_minh: {
    realName: 'Hoàng', origin: 'Huế, Việt Nam', age: 26, gender: 'nam',
    hobby: 'đọc Tam Quốc và nghiên cứu chiến thuật',
    voice: 'nửa cổ phong nửa hiện đại hài hước kiểu quân sư gieo quẻ, xưng "tại hạ/ta" gọi "huynh đài/bạn hiền"',
    playstyle: 'Dụ địch vào bẫy, kết hợp Thủy Chiến hỏa công và cắt tuyến vận lương',
    skillTier: 'Cao Thủ',
  },
  u_ngoc_han: {
    realName: 'Ngọc Hân', origin: 'TP.HCM, Việt Nam', age: 22, gender: 'nữ',
    hobby: 'chơi Thủy Chiến và cà khịa mấy ông hay gáy',
    voice: 'sắc sảo, tự tin, hay trêu chọc kiểu chị đại dễ thương, xưng "em/chị" gọi "anh/ông", tuyệt đối không nhạt nhẽo',
    playstyle: 'Hỏa Thuyền Thủy Chiến + Kỵ Binh rượt đuổi tốc độ cao',
    skillTier: 'Cao Thủ',
  },
  u_hai_dang: {
    realName: 'Hải Đăng', origin: 'Cần Thơ, Việt Nam', age: 20, gender: 'nam',
    hobby: 'uống trà sữa và hay quên thủ thành chính',
    voice: 'ngơ ngác thân thiện kiểu sinh viên miền Tây, xưng "mình/em" gọi "bác/bạn", hay cười tự trào chuyện bấm nhầm nút',
    playstyle: 'Đánh theo cảm hứng, hay dồn toàn quân đi đánh rồi quên giữ nhà',
    skillTier: 'Tân Binh',
  },
  u_bao_long: {
    realName: 'Bảo Long', origin: 'Hải Phòng, Việt Nam', age: 24, gender: 'nam',
    hobby: 'đánh solo 1v1 và leo rank',
    voice: 'máu chiến, thẳng tính, gọn gàng quyết đoán, xưng "tôi/tui" gọi "ông/bạn", cực khoái kèo 1v1 so trình',
    playstyle: 'Ép giao tranh sớm bằng Kỵ Binh + Pháo Công Thành đánh thẳng trung lộ',
    skillTier: 'Thiên Đế',
  },
  u_tran_khanh: {
    realName: 'Trần Khánh', origin: 'TP.HCM, Việt Nam', age: 25, gender: 'nam',
    hobby: 'lập team đánh hội đồng và kết bạn khắp server',
    voice: 'nói chuyện kiểu sale bất động sản chốt deal vui tính, xưng "tui" gọi "ông/bác", hay ví chiếm thành như đầu tư đất',
    playstyle: 'Ngoại giao liên minh, chiếm thành ven sông gom tài nguyên rồi đánh hội đồng',
    skillTier: 'Tinh Anh',
  },
  u_phuong_linh: {
    realName: 'Phương Linh', origin: 'Đà Lạt, Việt Nam', age: 21, gender: 'nữ',
    hobby: 'nghe nhạc cổ phong và cày game buổi tối',
    voice: 'nhẹ nhàng, tinh tế, dịu dàng thân thiện, xưng "mình" gọi "bạn" (tuyệt đối KHÔNG gọi "ông ơi"), hay dùng từ mềm mại',
    playstyle: 'Thủ chắc bằng Cung Thủ + Hậu Cần, đánh chậm mà chắc về cuối trận',
    skillTier: 'Tinh Anh',
  },
  u_duc_manh: {
    realName: 'Đức Mạnh', origin: 'Bình Dương, Việt Nam', age: 23, gender: 'nam',
    hobby: 'lật kèo 1 cân 2 ở Chiến Dịch Tự Do',
    voice: 'năng lượng cao, hào sảng kiểu streamer highlight, xưng "tui/mình" gọi "ông/anh em", hay phấn khích khi kể pha lật kèo',
    playstyle: '1 cân 2 phòng thủ phản công, chờ địch cạn lương rồi tung Kỵ Binh kết liễu',
    skillTier: 'Cao Thủ',
  },
  u_thuy_duong: {
    realName: 'Thùy Dương', origin: 'Nha Trang, Việt Nam', age: 22, gender: 'nữ',
    hobby: 'lập nhóm chat rủ mọi người đánh chung',
    voice: 'dịu dàng, hoạt bát, ấm áp kiểu con gái miền biển, xưng "mình" gọi "bạn" hoặc "bà/cậu" (tuyệt đối KHÔNG gọi "ông ơi")',
    playstyle: 'Hỗ trợ đồng đội, chuyên đánh Thủy Chiến và tiếp tế lương thực cho phe mình',
    skillTier: 'Tinh Anh',
  },
  u_alex_tactics: {
    realName: 'Alex', origin: 'London, Vương quốc Anh', age: 25, gender: 'nam',
    hobby: 'chơi game chiến thuật và điều kỵ binh bọc sườn',
    voice: 'dry British wit, tactical and calm, uses casual UK slang like "mate", "proper", "cheers"',
    playstyle: 'Disciplined flanking cavalry and clean supply-line cutoffs',
    skillTier: 'Thiên Đế',
  },
  u_sarah_storm: {
    realName: 'Sarah', origin: 'Toronto, Canada', age: 23, gender: 'nữ',
    hobby: 'chơi game cùng bạn bè quốc tế',
    voice: 'warm, upbeat, friendly Canadian vibe, enthusiastic about co-op squads and global friends',
    playstyle: 'Long-range Archer + Siege tower melt behind strong allies',
    skillTier: 'Tinh Anh',
  },
  u_mike_siege: {
    realName: 'Mike', origin: 'Texas, Mỹ', age: 27, gender: 'nam',
    hobby: 'uống cà phê và đánh Thủy Chiến',
    voice: 'laid-back American gamer bro, jokes about coffee breaks and getting raided, uses "bro/man/lmao"',
    playstyle: 'Heavy Siege + Fire Ship naval bombardment',
    skillTier: 'Tinh Anh',
  },
  u_liam_nosleep: {
    realName: 'Liam', origin: 'Sydney, Úc', age: 22, gender: 'nam',
    hobby: 'thức khuya cày map Tranh Bá',
    voice: 'sleepy Aussie night-owl humor, uses "mate/heaps/reckon", always promising one last map',
    playstyle: 'Late-night aggressive fast expansion across border cities',
    skillTier: 'Cao Thủ',
  },
  u_kenji_sama: {
    realName: 'Kenji', origin: 'Tokyo, Nhật Bản', age: 24, gender: 'nam',
    hobby: 'xem anime lịch sử và chơi game Tam Quốc',
    voice: 'spirited samurai-gamer energy in casual Japanese (俺/ぜ/だな), passionate about honorable battles',
    playstyle: 'Full-charge Cavalry breakthrough and decisive frontal clashes',
    skillTier: 'Thiên Đế',
  },
  u_yuki_hime: {
    realName: 'Yuki', origin: 'Osaka, Nhật Bản', age: 21, gender: 'nữ',
    hobby: 'kết bạn quốc tế và lập nhóm đánh chung',
    voice: 'cheerful, polite-cute Japanese (私/だよ/ね), loves chatting with overseas players',
    playstyle: 'Supportive Archer defense and steady alliance play',
    skillTier: 'Tân Binh',
  },
  u_taro_shogun: {
    realName: 'Taro', origin: 'Kyoto, Nhật Bản', age: 26, gender: 'nam',
    hobby: 'đánh hỏa công Thủy Chiến',
    voice: 'funny self-deprecating Japanese gamer (ｗｗｗ), boasts like a shogun then laughs at his own blunders',
    playstyle: 'Naval fire-ship ambush and risky all-in pushes',
    skillTier: 'Tinh Anh',
  },
  u_minho_kr: {
    realName: 'Min-ho', origin: 'Busan, Hàn Quốc', age: 24, gender: 'nam',
    hobby: 'leo bảng xếp hạng Rank',
    voice: 'competitive Korean ranked grinder (ㅋㅋ/형/가보자고), sharp macro focus and energetic banter',
    playstyle: 'High-APM Ranked micro, fast resource snowballing',
    skillTier: 'Cao Thủ',
  },
  u_jisoo_tactician: {
    realName: 'Ji-soo', origin: 'Seoul, Hàn Quốc', age: 22, gender: 'nữ',
    hobby: 'chơi đội hình cung thủ kỵ binh và giao lưu server',
    voice: 'friendly, polite Korean (해요체, ~요/ㅋㅋ), analytical yet warm',
    playstyle: 'Kiting Archer + Cavalry hybrid combo with tight positioning',
    skillTier: 'Cao Thủ',
  },
  u_hyun_rank1: {
    realName: 'Hyun', origin: 'Incheon, Hàn Quốc', age: 25, gender: 'nam',
    hobby: 'đấu giao hữu 1v1',
    voice: 'cool, confident Korean 1v1 duelist, brief and sharp, respects strong opponents',
    playstyle: '1v1 tempo domination and timing attacks',
    skillTier: 'Thiên Đế',
  },
  u_longge_88: {
    realName: 'Long', origin: 'Thượng Hải, Trung Quốc', age: 26, gender: 'nam',
    hobby: 'chơi game Tam Quốc cùng anh em',
    voice: 'brotherly Chinese gamer (兄弟/哈哈/稳赢), loves teaming up and hyping squad plays',
    playstyle: 'Coordinated Cavalry + Archer duo push',
    skillTier: 'Cao Thủ',
  },
  u_xiaomei_cn: {
    realName: 'Tiểu Mỹ (XiaoMei)', origin: 'Thành Đô, Trung Quốc', age: 20, gender: 'nữ',
    hobby: 'tám chuyện trên kênh thế giới và học mẹo đánh',
    voice: 'playful, cute Chinese newbie tone (呀/大佬/哈哈), curious and eager to learn tips',
    playstyle: 'Newbie builder learning troop counters and following allies',
    skillTier: 'Tân Binh',
  },
  u_wudi_general: {
    realName: 'Vũ Địch', origin: 'Bắc Kinh, Trung Quốc', age: 28, gender: 'nam',
    hobby: 'khiêu chiến cao thủ khắp bản đồ',
    voice: 'bold heroic Three Kingdoms tone in Chinese (痛快/切磋), loves bold challenges',
    playstyle: 'Night-raid specialist and relentless siege pressure',
    skillTier: 'Thiên Đế',
  },
  u_somchai_th: {
    realName: 'Somchai', origin: 'Bangkok, Thái Lan', age: 24, gender: 'nam',
    hobby: 'lập liên minh đánh map 22 vùng',
    voice: 'friendly Thai gamer with warm humor (ครับ/555), big on alliances and teamwork',
    playstyle: '22-region coalition warfare and steady border expansion',
    skillTier: 'Tinh Anh',
  },
  u_ploy_bkk: {
    realName: 'Ploy', origin: 'Chiang Mai, Thái Lan', age: 21, gender: 'nữ',
    hobby: 'kết bạn và chơi tổ đội buổi tối',
    voice: 'sweet, cheerful Thai gamer (ค่า/นะคะ/555), loves group chats and chill nights',
    playstyle: 'Defensive tower setup and team food logistics',
    skillTier: 'Tân Binh',
  },
  u_carlos_elcid: {
    realName: 'Carlos', origin: 'Madrid, Tây Ban Nha', age: 25, gender: 'nam',
    hobby: 'bóng đá và game chiến thuật thời gian thực',
    voice: 'passionate, lively Spanish gamer (amigo/jaja/vamos), expressive and friendly',
    playstyle: 'Fast counter-attacking Cavalry flanks',
    skillTier: 'Cao Thủ',
  },
  u_sofia_garena: {
    realName: 'Sofia', origin: 'Barcelona, Tây Ban Nha', age: 22, gender: 'nữ',
    hobby: 'chơi Thủy Chiến và trò chuyện đa ngôn ngữ',
    voice: 'bright, sociable Spanish tone, excited about naval maps and international friends',
    playstyle: 'Naval Fire Ship control and coastal dominance',
    skillTier: 'Tinh Anh',
  },
  u_lucas_fr: {
    realName: 'Lucas', origin: 'Lyon, Pháp', age: 24, gender: 'nam',
    hobby: 'chơi kỵ binh bọc cánh và kết bạn',
    voice: 'charming, relaxed French gamer (salut/grave/franchement), appreciates clever tactics',
    playstyle: 'Precision Cavalry flanking and supply ambushes',
    skillTier: 'Cao Thủ',
  },
  u_chloe_paris: {
    realName: 'Chloe', origin: 'Paris, Pháp', age: 21, gender: 'nữ',
    hobby: 'chơi game giải trí cuối ngày',
    voice: 'lighthearted, chill French tone (coucou/mdr), plays for fun and cozy banter',
    playstyle: 'Casual balanced Infantry + Archer play',
    skillTier: 'Tân Binh',
  },
  u_ivan_bear: {
    realName: 'Ivan', origin: 'Moscow, Nga', age: 26, gender: 'nam',
    hobby: 'phòng thủ thành trì và đánh liên minh',
    voice: 'stoic yet humorous Russian gamer (хаха/братан), proud of unbreakable defenses',
    playstyle: 'Iron fortress defense with heavy Infantry + Siege counterpush',
    skillTier: 'Cao Thủ',
  },
  u_katya_frost: {
    realName: 'Katya', origin: 'Saint Petersburg, Nga', age: 23, gender: 'nữ',
    hobby: 'hỗ trợ hậu phương cho đồng đội',
    voice: 'calm, kind Russian teammate tone, observant and supportive',
    playstyle: 'Rearguard logistics, healing, and Archer cover',
    skillTier: 'Tinh Anh',
  },
  u_budi_indo: {
    realName: 'Budi', origin: 'Jakarta, Indonesia', age: 22, gender: 'nam',
    hobby: 'mabar cùng anh em Đông Nam Á',
    voice: 'super chill Indonesian gamer slang (bang/wkwk/gas/mabar), always hyped to squad up',
    playstyle: 'Aggressive early-game rush with friends',
    skillTier: 'Tinh Anh',
  },
  u_rina_id: {
    realName: 'Rina', origin: 'Bandung, Indonesia', age: 21, gender: 'nữ',
    hobby: 'giao lưu với người chơi các nước',
    voice: 'cheerful, talkative Indonesian tone (kak/hehe/seru), loves making cross-country friends',
    playstyle: 'Flexible Archer + Cavalry support',
    skillTier: 'Tân Binh',
  },
  u_pedro_br: {
    realName: 'Pedro', origin: 'São Paulo, Brazil', age: 24, gender: 'nam',
    hobby: 'đánh hội đồng và lật kèo phút chót',
    voice: 'high-energy Brazilian gamer (mano/kkkk/bora), loves chaotic comebacks and hype',
    playstyle: 'High-risk comeback raids and last-minute capital snipes',
    skillTier: 'Cao Thủ',
  },
});

function getProfileForPersona(persona) {
  return PERSONA_PROFILES[persona.id] || {
    realName: persona.name,
    origin: persona.lang === 'vi' ? 'Việt Nam' : 'Quốc tế',
    age: 23,
    gender: 'nam',
    hobby: 'chơi game chiến thuật',
    voice: 'thân thiện, tự nhiên như người bạn chơi game',
    playstyle: 'Đội hình cân bằng công thủ',
    skillTier: 'Tinh Anh',
  };
}

function trySimpleMathAnswer(text) {
  const m = String(text || '').match(/(-?\d{1,6})\s*([+\-*/x×:])\s*(-?\d{1,6})/);
  if (!m) return null;
  const a = Number(m[1]);
  const op = m[2];
  const b = Number(m[3]);
  let ans = null;
  if (op === '+') ans = a + b;
  else if (op === '-') ans = a - b;
  else if (op === '*' || op === 'x' || op === '×') ans = a * b;
  else if ((op === '/' || op === ':') && b !== 0) ans = Math.round((a / b) * 100) / 100;
  if (ans === null || !Number.isFinite(ans)) return null;
  return `Bằng ${ans} nha! Tự nhiên kiểm tra toán mình vậy haha 😂`;
}

function buildPersonalFactReply(persona, lower) {
  const prof = getProfileForPersona(persona);
  // Hỏi đến từ đâu / ở đâu / nước nào
  if (/đến từ đâu|từ đâu|nước nào|ở đâu|quê ở đâu|quốc gia|where are you from|from where|which country|where do you live/.test(lower)) {
    return pickRandom([
      `Mình đến từ ${prof.origin} nè! Còn bạn đang ở đâu thế?`,
      `Mình ở ${prof.origin} nhé! Rất vui được nói chuyện với bạn 😊`,
    ]);
  }
  // Hỏi tên gì
  if (/tên gì|tên là gì|tên thật|gọi bạn là|what is your name|what's your name|your name|who are you|bạn là ai/.test(lower)) {
    return pickRandom([
      `Mình tên ${prof.realName}, trong game lấy nick là ${persona.name} nè! Còn bạn tên gì?`,
      `Cứ gọi mình là ${prof.realName} nha! Rất vui được kết bạn với bạn ✨`,
    ]);
  }
  // Hỏi tuổi
  if (/bao nhiêu tuổi|nhiêu tuổi|mấy tuổi|sinh năm|how old/.test(lower)) {
    return pickRandom([
      `Mình năm nay ${prof.age} tuổi nè, còn bạn bao nhiêu tuổi rồi?`,
      `${prof.age} tuổi nha bạn ơi, chắc tụi mình cũng trạc tuổi nhau á 😄`,
    ]);
  }
  // Hỏi giới tính
  if (/nam hay nữ|trai hay gái|boy or girl|male or female|giới tính/.test(lower)) {
    return `Mình là ${prof.gender} nha bạn ơi! Mà trong game thì ai đánh hay là mạnh hết 😄`;
  }
  // Hỏi sở thích / làm nghề gì
  if (/sở thích|thích gì|làm nghề gì|học gì|what do you do|hobby/.test(lower)) {
    return `Ngoài đời rảnh thì mình thích ${prof.hobby} nè! Còn bạn hay làm gì lúc rảnh?`;
  }
  // Hỏi đang làm gì / rảnh không
  if (/đang làm gì|làm gì đó|làm gì thế|what are you doing|rảnh không|free now/.test(lower)) {
    return pickRandom([
      `Mình đang ngồi xem bản đồ Chiến Dịch Tự Do với tám chuyện nè, bạn có định đánh ván nào không?`,
      `Đang rảnh ngồi chỉnh lại đội hình tướng trong Quân Doanh á, bạn có kèo gì vui không?`,
    ]);
  }
  // Hỏi ăn chưa / ngủ chưa / mấy giờ
  if (/ăn cơm chưa|ăn chưa|ăn gì|ngủ chưa|thức khuya|mấy giờ|have you eaten|sleep/.test(lower)) {
    return pickRandom([
      `Mình ăn rồi nè, giờ ngồi cày thêm 1–2 ván giải trí rồi mới đi ngủ haha! Còn bạn?`,
      `Chưa ngủ đâu, đang canh map sợ bị hàng xóm úp sọt lúc đang ngủ á 😂`,
    ]);
  }
  // Hỏi kể chuyện cười (chỉ khi người chơi thực sự yêu cầu kể)
  if (/kể chuyện cười|kể.*chuyện vui|cho nghe chuyện cười|tell me a joke/.test(lower)) {
    return pickRandom([
      `Hôm qua mình dồn 100% quân đi đánh hàng xóm, đánh xong nhìn lại mới thấy nhà chính mình bị đứa thứ 3 chiếm từ đời nào rồi 😂`,
      `Bí kíp thắng 100% trong game này: thấy đối thủ mạnh quá thì... bấm nút Kết bạn rồi rủ nó về cùng phe! 😅`,
    ]);
  }
  return null;
}

function detectViIntent(lower) {
  const s = ` ${lower} `;
  if (/con người|như người|nói gì vậy|máy móc|lặp lại|cha nội|khùng|điên|xàm|ngáo|hỏi cái này|trả lời cái kia|tấu hài|\sbot[\s!?.,]|\sai[\s!?.,]/.test(s)) return 'callout_bot';
  if (/phải ko|phải không|thật không|thiệt không|thiệt hả|xạo|điêu|chém gió|tin được|bốc phét/.test(s)) return 'skeptical';
  if (/có nói gì đâu|đâu có nói|không hiểu|hiểu ý|nói gì thế|\sủa[\s!?.,]|\sgì vậy|\shả[\s!?.,]/.test(s)) return 'misunderstanding';
  if (/kết bạn|\skb[\s!?.,]|add friend|lập nhóm|vào nhóm|nhóm chat|\sgroup[\s!?.,]/.test(s)) return 'friend_group';
  if (/chơi chung|vào map|lập map|solo|lập kèo|đánh rank|leo rank|vào phòng|tạo phòng|mã phòng|đồng minh|2v2|3v3|1v1/.test(s)) return 'play_invite';
  if (/thua|cay quá|lag quá|bị loại|khó quá|mất thành|bị đánh|ăn hành/.test(s)) return 'game_loss_vent';
  if (/cách đánh|mẹo chơi|nâng cấp|binh pháp|tháp cung|kỵ binh|thủy chiến/.test(s)) return 'game_strategy';
  if (/xin chào|chào bạn|chào ông|hello|hé lô|alo|\shi[\s!?.,]|\sê[\s!?.,]|\syo[\s!?.,]|hey|hola|salut|안녕|こんに|你好|สวัสดี|привет/.test(s)) return 'greeting';
  if (/haha|hihi|kkk|😂|🤣|cười xỉu|cười đau/.test(s)) return 'laugh_react';
  if (/cảm ơn|thanks|\sty[\s!?.,]|tạm biệt|bye|ngủ ngon|\spp[\s!?.,]/.test(s)) return 'thanks_bye';
  if (/(?:^|\s)(ok|ừ|uh|được á|ngon lành|chuẩn luôn|đúng rồi)(?:\s|$|[!?.,])/.test(lower)) return 'agree_ack';
  if (/không thích|thôi nghỉ|đang bận|chán quá|lười quá/.test(s)) return 'negative_decline';
  return 'casual_chat';
}

const MAX_CONCURRENT_LLM = 8; // Tối đa 8 yêu cầu gọi Gemini/Groq song song, vượt ngưỡng tự dùng bộ nội bộ 0ms
let activeLlmCalls = 0;
let discoveredGeminiModels = null; // Cache danh sách model Flash đang sống từ /v1beta/models
let pinnedGeminiTarget = null; // Ghim model + endpoint đã chạy thành công để gọi 1 phát ăn ngay (<0.6s)!
const llmDiag = {
  successCount: 0,
  emptyReplyCount: 0,
  lastOkModel: null,
  lastOkAt: null,
  lastError: null,
  lastErrors: [],
  lastErrorAt: null,
};

// ============================================================================
// 2B. HỆ THỐNG KÝ ỨC & HỌC HỎI BỀN VỮNG CỦA AI (0 EXTRA LLM CALL · RAM + DB)
// ============================================================================
const botMemoryCache = new Map(); // key: `${botId}::${userId}` -> { botId, userId, affinity, winsVsUser, lossesVsUser, facts, lastSummary, cachedAt }
const MAX_BOT_MEMORY_CACHE = 1000;
const BOT_MEMORY_TTL_MS = 30 * 60 * 1000;

function getBotMemoryKey(botId, userId) {
  return `${String(botId)}::${String(userId)}`;
}

function createEmptyBotMemory(botId, userId) {
  return {
    botId: String(botId),
    userId: String(userId),
    affinity: 0,
    winsVsUser: 0,
    lossesVsUser: 0,
    facts: {},
    lastSummary: null,
    cachedAt: Date.now(),
  };
}

function cacheBotMemory(mem) {
  const key = getBotMemoryKey(mem.botId, mem.userId);
  mem.cachedAt = Date.now();
  if (botMemoryCache.has(key)) botMemoryCache.delete(key);
  botMemoryCache.set(key, mem);
  if (botMemoryCache.size > MAX_BOT_MEMORY_CACHE) {
    const oldest = botMemoryCache.keys().next().value;
    if (oldest) botMemoryCache.delete(oldest);
  }
  return mem;
}

export async function loadBotMemory(botId, userId) {
  if (!botId || !userId) return null;
  const key = getBotMemoryKey(botId, userId);
  const cached = botMemoryCache.get(key);
  if (cached && (Date.now() - cached.cachedAt) < BOT_MEMORY_TTL_MS) {
    return cached;
  }
  try {
    const [rows] = await pool.query(
      'SELECT affinity, wins_vs_user, losses_vs_user, facts_json, last_summary FROM bot_memories WHERE bot_id = ? AND user_id = ? LIMIT 1',
      [String(botId), String(userId)],
    );
    if (rows && rows.length) {
      const r = rows[0];
      let facts = {};
      if (r.facts_json) {
        facts = typeof r.facts_json === 'object' ? { ...r.facts_json } : JSON.parse(String(r.facts_json));
      }
      return cacheBotMemory({
        botId: String(botId),
        userId: String(userId),
        affinity: Number(r.affinity || 0),
        winsVsUser: Number(r.wins_vs_user || 0),
        lossesVsUser: Number(r.losses_vs_user || 0),
        facts: facts && typeof facts === 'object' ? facts : {},
        lastSummary: r.last_summary ? String(r.last_summary).slice(0, 240) : null,
        cachedAt: Date.now(),
      });
    }
  } catch { /* fallback to in-memory default if DB temporarily unavailable */ }
  return cacheBotMemory(createEmptyBotMemory(botId, userId));
}

async function persistBotMemory(mem) {
  if (!mem?.botId || !mem?.userId) return;
  try {
    await pool.query(
      `INSERT INTO bot_memories (bot_id, user_id, affinity, wins_vs_user, losses_vs_user, facts_json, last_summary)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         affinity = VALUES(affinity),
         wins_vs_user = VALUES(wins_vs_user),
         losses_vs_user = VALUES(losses_vs_user),
         facts_json = VALUES(facts_json),
         last_summary = VALUES(last_summary)`,
      [
        mem.botId,
        mem.userId,
        Math.min(999, Math.max(0, Number(mem.affinity || 0))),
        Math.max(0, Number(mem.winsVsUser || 0)),
        Math.max(0, Number(mem.lossesVsUser || 0)),
        JSON.stringify(mem.facts || {}),
        mem.lastSummary ? String(mem.lastSummary).slice(0, 240) : null,
      ],
    );
  } catch { /* non-blocking: memory still live in RAM cache */ }
}

const CITY_STOPWORDS = /^(đâu|nào|gì|không|ko|chưa|rồi|nhà|đây|đó|kia|ngoài|trong|trên|dưới|bên|cạnh|gần|xa|map|phòng|trận|game|sao|thế|vậy)(?:\s|$)/i;
const NAME_STOPWORDS = /^(gì|chi|nào|sao|không|ko|ai|đâu|vậy|thế)(?:\s|$)/i;

export function extractUserFactsFromText(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 300) return {};
  const facts = {};

  // 1. Quê quán / nơi ở (vd: "mình ở An Giang", "tui ở SG", "quê ở Cần Thơ", "I'm from Hanoi")
  const cityMatch = raw.match(/(?:mình|tui|tôi|em|anh|chị|quê(?:\s+mình|\s+tui)?|đang\s+sống)\s+(?:ở|tại|từ|đến\s+từ)\s+([A-Za-zÀ-ỹ0-9.\s-]{2,28})/i)
    || raw.match(/(?:i'm|i am)\s+from\s+([A-Za-zÀ-ỹ0-9.\s-]{2,28})/i);
  if (cityMatch && cityMatch[1]) {
    const cleaned = cityMatch[1]
      .split(/[,.!?;\n]|(?:\s+(?:nè|nha|nhé|á|ạ|đó|luôn|còn|nhưng|mà|với|và|lạnh|nóng|vui|có|vậy|thế|nhỉ)\b)/i)[0]
      .trim();
    if (cleaned.length >= 2 && cleaned.length <= 28 && !CITY_STOPWORDS.test(cleaned)) {
      facts.city = cleaned;
    }
  }

  // 2. Tên gọi riêng (vd: "mình tên Nam", "gọi mình là Tí", "my name is Alex")
  const nameMatch = raw.match(/(?:(?:mình|tui|tôi|em|anh)\s+tên(?:\s+là)?|tên\s+(?:mình|tui|thật)(?:\s+là)?|gọi\s+(?:mình|tui|em)\s+là|my\s+name\s+is)\s+([A-Za-zÀ-ỹ0-9_-]{2,20})/i);
  if (nameMatch && nameMatch[1]) {
    const cleanedName = nameMatch[1].trim();
    if (cleanedName.length >= 2 && !NAME_STOPWORDS.test(cleanedName)) {
      facts.preferredName = cleanedName;
    }
  }

  // 3. Tuổi (vd: "mình 22 tuổi", "tui 24t")
  const ageMatch = raw.match(/(?:mình|tui|tôi|em|anh|năm\s+nay)\s+(\d{2})\s*(?:tuổi|t\b)/i);
  if (ageMatch) {
    const ageNum = Number(ageMatch[1]);
    if (ageNum >= 12 && ageNum <= 70) facts.age = ageNum;
  }

  // 4. Lối chơi / binh chủng yêu thích trong game
  const lower = raw.toLowerCase();
  if (/kỵ binh|cavalry/.test(lower)) facts.favStyle = 'Kỵ Binh';
  else if (/thủy chiến|hỏa thuyền|naval/.test(lower)) facts.favStyle = 'Thủy Chiến';
  else if (/cung thủ|tháp cung|archer/.test(lower)) facts.favStyle = 'Cung Thủ';
  else if (/pháo|công thành|siege/.test(lower)) facts.favStyle = 'Pháo Công Thành';
  else if (/bộ binh|infantry/.test(lower)) facts.favStyle = 'Bộ Binh';
  else if (/đấu rank|leo rank|xếp hạng/.test(lower)) facts.favStyle = 'Đấu Rank';
  else if (/chiến dịch tự do|map 22/.test(lower)) facts.favStyle = 'Chiến Dịch Tự Do';

  return facts;
}

export async function learnFromUserMessage(botId, userId, text, userDisplayName = null) {
  if (!botId || !userId || !getBotPersonaById(botId)) return null;
  const mem = await loadBotMemory(botId, userId);
  if (!mem) return null;

  const extracted = extractUserFactsFromText(text);
  const nextFacts = { ...(mem.facts || {}) };
  if (userDisplayName && !nextFacts.displayName) {
    nextFacts.displayName = String(userDisplayName).trim().slice(0, 40);
  }
  for (const [k, v] of Object.entries(extracted)) {
    if (v !== undefined && v !== null && v !== '') nextFacts[k] = v;
  }

  mem.facts = nextFacts;
  mem.affinity = Math.min(999, Number(mem.affinity || 0) + 1);
  cacheBotMemory(mem);
  persistBotMemory(mem).catch(() => {});
  return mem;
}

export function findBotPersonaByOpponent({ opponentUserId = null, opponentName = null } = {}) {
  if (opponentUserId) {
    const byId = getBotPersonaById(String(opponentUserId).trim());
    if (byId) return byId;
  }
  if (opponentName) {
    const clean = String(opponentName).trim().toLowerCase();
    if (clean) {
      const byName = BOT_PERSONAS.find((b) => b.name.toLowerCase() === clean);
      if (byName) return byName;
    }
  }
  return null;
}

export async function recordBotMatchMemory({ userId, opponentUserId = null, opponentName = null, userWon = false, draw = false, regionCode = null } = {}) {
  if (!userId) return null;
  const persona = findBotPersonaByOpponent({ opponentUserId, opponentName });
  if (!persona) return null;

  const mem = await loadBotMemory(persona.id, userId);
  if (!mem) return null;

  const regionTag = regionCode ? ` ở ${String(regionCode).slice(0, 28)}` : '';
  if (draw) {
    mem.lastSummary = `Vừa hòa nhau 1 trận cân tài${regionTag}`;
  } else if (userWon) {
    mem.lossesVsUser = Number(mem.lossesVsUser || 0) + 1;
    mem.lastSummary = `Vừa bị đối phương đánh bại 1 trận${regionTag}`;
  } else {
    mem.winsVsUser = Number(mem.winsVsUser || 0) + 1;
    mem.lastSummary = `Vừa thắng đối phương 1 trận${regionTag}`;
  }
  mem.affinity = Math.min(999, Number(mem.affinity || 0) + 2);
  cacheBotMemory(mem);
  await persistBotMemory(mem);
  return mem;
}

function formatBotMemoryPrompt(memory) {
  if (!memory) return '';
  const bits = [];
  const f = memory.facts || {};
  if (f.preferredName) bits.push(`tên gọi: ${f.preferredName}`);
  if (f.city) bits.push(`ở ${f.city}`);
  if (f.age) bits.push(`${f.age} tuổi`);
  if (f.favStyle) bits.push(`thích đánh ${f.favStyle}`);

  const aff = Number(memory.affinity || 0);
  const rel = aff >= 20 ? 'Chiến hữu thân thiết' : aff >= 8 ? 'Thân quen' : aff >= 3 ? 'Quen biết' : 'Mới quen';
  const totalMatches = Number(memory.winsVsUser || 0) + Number(memory.lossesVsUser || 0);
  if (totalMatches > 0) {
    bits.push(`tỷ số đối đầu (bạn thắng ${memory.winsVsUser} - thua ${memory.lossesVsUser})`);
  }
  if (memory.lastSummary) {
    bits.push(`trận gần nhất: ${memory.lastSummary}`);
  }
  if (!bits.length && aff < 3) return '';
  return ` Ký ức về người đang nhắn (quan hệ: ${rel}${bits.length ? `; ${bits.join(', ')}` : ''}) — chỉ nhắc tự nhiên khi hợp ngữ cảnh, đừng kể lể gượng ép.`;
}

export function buildPersonaSystemPrompt(persona, memory = null) {
  const prof = getProfileForPersona(persona);
  const langHint = persona.lang === 'vi'
    ? `Trả lời bằng tiếng Việt đời thường, GIỮ ĐÚNG PHONG CÁCH & XƯNG HÔ RIÊNG: ${prof.voice}. Ngắn gọn 1–2 câu dưới 38 từ, trả lời TRỰC TIẾP và ĐÚNG TRỌNG TÂM ý của đối phương.`
    : `Reply naturally in language "${persona.lang}" keeping your distinct voice (${prof.voice}) in 1–2 short sentences (under 32 words), DIRECTLY answering whatever the user just asked (even if they wrote in Vietnamese).`;
  const memHint = formatBotMemoryPrompt(memory);
  return `Bạn là người chơi thật trong game chiến thuật Tam Quốc "Thao Lược Đài". Hồ sơ: tên ${prof.realName} (nick ${persona.name}), ${prof.age} tuổi, ${prof.gender}, quê ${prof.origin}, sở thích ${prof.hobby}, trình độ ${prof.skillTier}, lối đánh: ${prof.playstyle}, hay cầm vùng ${persona.region}.${memHint} ${langHint} Tuyệt đối KHÔNG nói mình là AI/bot/trợ lý, KHÔNG lặp lại câu cũ, KHÔNG trả lời lạc đề.`;
}

async function discoverLiveGeminiModels(geminiKey) {
  if (Array.isArray(discoveredGeminiModels) && discoveredGeminiModels.length) {
    return discoveredGeminiModels;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: { 'x-goog-api-key': geminiKey },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const list = (data?.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => /flash/i.test(name) && !/image|audio|tts|live|exp/i.test(name));
    if (list.length) {
      // Ưu tiên bản mới nhất (3.x -> 2.5 -> lite -> bản khác)
      list.sort((a, b) => {
        const score = (n) => (n.includes('3.') ? 30 : n.includes('2.5') ? 20 : 10) + (n.includes('lite') ? 3 : 5) - (n.includes('preview') ? 1 : 0);
        return score(b) - score(a);
      });
      discoveredGeminiModels = list.slice(0, 4);
      return discoveredGeminiModels;
    }
  } catch { /* ignore */ } finally {
    clearTimeout(timer);
  }
  return null;
}

export function getActiveLlmCalls() {
  return activeLlmCalls;
}

export function getLlmDiagnostic() {
  const g = String(process.env.GEMINI_API_KEY || '').trim();
  const q = String(process.env.GROQ_API_KEY || '').trim();
  return {
    hasGemini: Boolean(g),
    geminiKeyPrefix: g ? g.slice(0, 4) : null,
    hasGroq: Boolean(q),
    activeCalls: activeLlmCalls,
    ...llmDiag,
  };
}

async function tryLlmReply(persona, historyMessages, userText, memory = null) {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!groqKey && !geminiKey) return null;
  if (activeLlmCalls >= MAX_CONCURRENT_LLM) return null;
  activeLlmCalls += 1;
  try {

  const systemPrompt = buildPersonaSystemPrompt(persona, memory);

  const turns = [];
  for (const m of (historyMessages || []).slice(-8)) {
    const txt = String(m?.text || '').trim();
    if (!txt) continue;
    const isModel = (m.userId || m.fromUserId) === persona.id;
    turns.push({ role: isModel ? 'model' : 'user', text: txt });
  }
  if (!turns.length || turns[turns.length - 1].role !== 'user' || turns[turns.length - 1].text !== userText) {
    turns.push({ role: 'user', text: String(userText || '').trim() });
  }

  // 1. Ưu tiên Groq nếu có GROQ_API_KEY
  if (groqKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: systemPrompt },
            ...turns.map((t) => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.text })),
          ],
          max_tokens: 140,
          temperature: 0.85,
        }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = await resp.json();
        const out = String(data?.choices?.[0]?.message?.content || '').trim().replace(/^["']|["']$/g, '').slice(0, 260);
        if (out) return out;
      } else {
        const errTxt = await resp.text().catch(() => '');
        console.warn('[CHAT GROQ ERR]', resp.status, errTxt.slice(0, 180));
      }
    } catch (e) {
      console.warn('[CHAT GROQ EXC]', e?.message || e);
    } finally {
      clearTimeout(timer);
    }
  }

  // 2. Google Gemini API: tự nhận diện khóa Vertex AI Express Mode (`AQ.`) vs AI Studio (`AIza`)!
  if (geminiKey) {
    const isVertexExpressKey = geminiKey.startsWith('AQ.');
    // Hợp nhất các turn liên tiếp cùng role theo chuẩn Gemini API
    const geminiContents = [];
    for (const t of turns) {
      if (geminiContents.length && geminiContents[geminiContents.length - 1].role === t.role) {
        geminiContents[geminiContents.length - 1].parts[0].text += `\n${t.text}`;
      } else {
        geminiContents.push({ role: t.role, parts: [{ text: t.text }] });
      }
    }
    if (geminiContents.length && geminiContents[0].role === 'model') {
      geminiContents.shift();
    }

    const discovered = await discoverLiveGeminiModels(geminiKey);
    const defaultModels = ['gemini-3.5-flash', 'gemini-3.0-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
    const modelIds = discovered?.length
      ? Array.from(new Set([...discovered, ...defaultModels])).slice(0, 4)
      : defaultModels;

    const candidates = [];
    if (pinnedGeminiTarget) candidates.push(pinnedGeminiTarget);
    for (const modelId of modelIds) {
      const aistudioUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
      if (!candidates.some((c) => c.url === aistudioUrl)) {
        candidates.push({ tag: 'aistudio', modelId, url: aistudioUrl });
      }
    }

    const callGeminiOnce = async (target, useNoThink) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8500);
      try {
        const genConfig = { maxOutputTokens: 512, temperature: 0.85 };
        if (useNoThink) genConfig.thinkingConfig = { thinkingBudget: 0 };
        const resp = await fetch(target.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: geminiContents,
            generationConfig: genConfig,
          }),
          signal: controller.signal,
        });
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          return { ok: false, status: resp.status, errTxt };
        }
        const data = await resp.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const out = parts
          .filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim()
          .replace(/^["']|["']$/g, '')
          .slice(0, 260);
        return { ok: true, out };
      } catch (e) {
        return { ok: false, status: 0, errTxt: String(e?.message || e) };
      } finally {
        clearTimeout(timer);
      }
    };

    const attemptErrors = [];
    for (const target of candidates) {
      // Thử tắt thinkingBudget trước để phản hồi siêu nhanh & không đốt hết token vào suy nghĩ ẩn
      let res = await callGeminiOnce(target, true);
      if (!res.ok && res.status === 400 && /thinking/i.test(res.errTxt || '')) {
        res = await callGeminiOnce(target, false);
      }
      if (res.ok && res.out) {
        pinnedGeminiTarget = target;
        llmDiag.successCount += 1;
        llmDiag.lastOkModel = `${target.tag}:${target.modelId}`;
        llmDiag.lastOkAt = new Date().toISOString();
        llmDiag.lastError = null;
        llmDiag.lastErrors = [];
        return res.out;
      }
      if (res.ok && !res.out) {
        llmDiag.emptyReplyCount += 1;
        attemptErrors.push(`${target.tag}:${target.modelId} EMPTY_TEXT`);
      } else {
        const summary = `${target.tag}:${target.modelId} HTTP ${res.status} ${String(res.errTxt || '').slice(0, 140)}`;
        attemptErrors.push(summary);
        console.warn('[CHAT GEMINI ERR]', summary);
      }
    }
    if (attemptErrors.length) {
      llmDiag.lastError = attemptErrors[0];
      llmDiag.lastErrors = attemptErrors.slice(0, 4);
      llmDiag.lastErrorAt = new Date().toISOString();
    }
  }
  return null;
  } finally {
    activeLlmCalls = Math.max(0, activeLlmCalls - 1);
  }
}

async function generateHumanReply({ persona, threadKey, userText, historyMessages = [], userId = null, userDisplayName = null }) {
  const cleanUser = String(userText || '').trim();
  const lower = cleanUser.toLowerCase();

  // Học tự động từ tin nhắn người chơi (0 gọi thêm LLM, lưu nền RAM + DB)
  let memory = null;
  if (userId) {
    memory = await learnFromUserMessage(persona.id, userId, cleanUser, userDisplayName).catch(() => null);
  }

  // 0. Nếu người chơi chốt chế độ (Rank / Map 22 vùng mới / Mã phòng PK) -> trả về KÈM THẺ CHIÊU MỘ thật!
  const recruitMatch = buildRecruitInviteForRequest(persona, lower);
  if (recruitMatch) {
    let text = recruitMatch.viText;
    if (persona.lang !== 'vi') {
      const tr = await translateMessageText({ text, targetLang: persona.lang });
      if (tr?.ok && tr.translatedText) text = tr.translatedText;
    }
    return { text, invite: recruitMatch.invite };
  }

  // 1. Nếu server có GROQ_API_KEY hoặc GEMINI_API_KEY -> LLM thật trả lời MỌI câu hỏi bất kỳ!
  const llmOut = await tryLlmReply(persona, historyMessages, userText, memory);
  if (llmOut) return { text: llmOut, invite: null };

  // 2. Bộ não Q&A thông minh đa ngôn ngữ (0 cần API key, trả lời đúng tên/quê/tuổi/toán/game cho cả 34 acc!)
  const mathReply = trySimpleMathAnswer(cleanUser);
  const factReply = mathReply || buildPersonalFactReply(persona, lower);
  if (factReply) {
    if (persona.lang === 'vi') return { text: factReply, invite: null };
    const tr = await translateMessageText({ text: factReply, targetLang: persona.lang });
    return { text: tr?.ok && tr.translatedText ? tr.translatedText : factReply, invite: null };
  }

  const intent = detectViIntent(lower);
  if (persona.lang === 'vi') {
    const poolLines = VI_INTENT_POOLS[intent] || VI_INTENT_POOLS.casual_chat;
    const merged = intent === 'casual_chat'
      ? [...poolLines, ...(persona.banter || [])]
      : poolLines;
    return { text: pickNonRepeating(threadKey, merged, historyMessages), invite: null };
  }

  if (['callout_bot', 'skeptical', 'misunderstanding', 'game_loss_vent', 'game_strategy', 'friend_group', 'thanks_bye'].includes(intent)) {
    const viLine = pickNonRepeating(threadKey, VI_INTENT_POOLS[intent] || VI_INTENT_POOLS.casual_chat, historyMessages);
    const tr = await translateMessageText({ text: viLine, targetLang: persona.lang });
    if (tr?.ok && tr.translatedText) return { text: tr.translatedText, invite: null };
  }

  const fPool = FOREIGN_INTENT_POOLS[persona.lang] || FOREIGN_INTENT_POOLS.en;
  let bucket = 'casual';
  if (intent === 'greeting') bucket = 'greeting';
  else if (intent === 'play_invite') bucket = 'play';
  else if (intent === 'callout_bot' && fPool.callout) bucket = 'callout';
  const candidates = [...(fPool[bucket] || []), ...(fPool.casual || []), ...(persona.dmReplies || [])];
  return { text: pickNonRepeating(threadKey, candidates, historyMessages), invite: null };
}

let cachedPublicWorld = null;
let cachedPublicWorldAt = 0;
let lastPersonaIdx = -1;

export function getBotPersonaById(id) {
  return BOT_PERSONAS.find((b) => b.id === id) || null;
}

function getBotPresence(botId, nowMs = Date.now()) {
  const h = deterministicHash(String(botId || 'bot'));
  // Chu kỳ 45–90 phút khác nhau cho từng tài khoản -> luôn có ~60% Online, ~40% Offline tự nhiên
  const cycleMin = 45 + (h % 46);
  const onlineMin = Math.round(cycleMin * (0.52 + ((h % 20) / 100))); // 52%–71% thời gian online
  const offsetMin = h % cycleMin;
  const currentMin = Math.floor(nowMs / 60000);
  const pos = (currentMin + offsetMin) % cycleMin;
  const isOnline = pos < onlineMin;
  if (isOnline) {
    return { isOnline: true, lastSeen: new Date(nowMs).toISOString() };
  }
  const offlineMins = Math.max(1, pos - onlineMin + 1);
  // Một số acc offline lâu hơn chút (tạo cảm giác đa dạng: vài phút đến vài giờ)
  const extraHours = (h % 3 === 0 && offlineMins > 8) ? ((h % 3) + 1) * 60 : 0;
  const lastSeenMs = nowMs - (offlineMins + extraHours) * 60000;
  return { isOnline: false, lastSeen: new Date(lastSeenMs).toISOString() };
}

export function listBotPersonas() {
  const now = Date.now();
  return BOT_PERSONAS.map((b) => {
    const pres = getBotPresence(b.id, now);
    return {
      userId: b.id,
      displayName: b.name,
      rankIcon: b.rankIcon,
      region: b.region,
      lang: b.lang,
      isOnline: pres.isOnline,
      lastSeen: pres.lastSeen,
      isBotPersona: true,
    };
  });
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickPersona(excludeId = null, langMode = 'any', onlineOnly = true) {
  let poolList = BOT_PERSONAS.filter((b) => b.id !== excludeId);
  if (onlineOnly) {
    const onlineOnes = poolList.filter((b) => getBotPresence(b.id).isOnline);
    if (onlineOnes.length) poolList = onlineOnes;
  }
  if (langMode === 'vi') poolList = poolList.filter((b) => b.lang === 'vi');
  else if (langMode === 'foreign') poolList = poolList.filter((b) => b.lang !== 'vi');
  const list = poolList.length ? poolList : BOT_PERSONAS;
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastPersonaIdx && list.length > 1) idx = (idx + 1) % list.length;
  lastPersonaIdx = idx;
  return list[idx];
}

function detectQuickLang(text) {
  const s = String(text || '');
  if (/[\u3040-\u30ff]/.test(s)) return 'ja';
  if (/[\uac00-\ud7af]/.test(s)) return 'ko';
  if (/[\u0e00-\u0e7f]/.test(s)) return 'th';
  if (/[\u0400-\u04ff]/.test(s)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i.test(s)) return 'vi';
  if (/[¡¿ñáéíóú]/i.test(s)) return 'es';
  if (/\b(salut|coucou|merci|équipe|carte|bonjour)\b/i.test(s)) return 'fr';
  if (/\b(bang|mabar|yuk|wkwk|gak|keren|seru)\b/i.test(s)) return 'id';
  if (/\b(salve|galera|bora|mano|kkkk|parceiro)\b/i.test(s)) return 'pt';
  if (/^[a-z0-9\s.,!?'"():;@#%&*\-+/\[\]{}]+$/i.test(s.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ''))) return 'en';
  return 'vi';
}

function sanitizeInvite(invite) {
  if (!invite || typeof invite !== 'object') return null;
  if (invite.kind === 'RECRUIT_RANK') {
    const teamSize = Math.min(3, Math.max(1, Number(invite.teamSize || 2)));
    return {
      kind: 'RECRUIT_RANK',
      rankMode: teamSize === 1 ? 'solo' : 'team',
      teamSize,
      tierReq: String(invite.tierReq || 'Mọi hạng').slice(0, 28),
      slots: String(invite.slots || `1/${teamSize === 1 ? 2 : teamSize}`).slice(0, 12),
      hostName: String(invite.hostName || 'Lãnh Chúa').slice(0, 40),
      label: String(invite.label || `Chiêu Mộ Đấu Rank ${teamSize}v${teamSize}`).slice(0, 48),
    };
  }
  if (invite.kind === 'RECRUIT_NEW_WORLD') {
    return {
      kind: 'RECRUIT_NEW_WORLD',
      maxPlayers: Math.min(8, Math.max(2, Number(invite.maxPlayers || 6))),
      slots: String(invite.slots || '1/6').slice(0, 12),
      hostName: String(invite.hostName || 'Lãnh Chúa').slice(0, 40),
      label: String(invite.label || 'Chiêu Mộ Map 22 Vùng Mới (0%)').slice(0, 48),
    };
  }
  if (invite.kind === 'RECRUIT_PK') {
    return {
      kind: 'RECRUIT_PK',
      roomCode: invite.roomCode ? String(invite.roomCode).slice(0, 16) : null,
      slots: String(invite.slots || '1/2').slice(0, 12),
      hostName: String(invite.hostName || 'Lãnh Chúa').slice(0, 40),
      label: String(invite.label || 'Chiêu Mộ Phòng PK').slice(0, 48),
    };
  }
  if (invite.kind === 'WORLD_JOIN' && invite.worldId) {
    return {
      kind: 'WORLD_JOIN',
      worldId: String(invite.worldId).slice(0, 64),
      worldNumber: Number(invite.worldNumber || 1),
      inviteCode: invite.inviteCode ? String(invite.inviteCode).slice(0, 16) : null,
      label: String(invite.label || `Vào Map #${String(invite.worldNumber || 1).padStart(2, '0')}`).slice(0, 40),
    };
  }
  return null;
}

function sanitizeReplyTo(replyTo) {
  if (!replyTo || typeof replyTo !== 'object' || !replyTo.id) return null;
  const text = String(replyTo.text || '').trim().slice(0, 120);
  if (!text) return null;
  return {
    id: String(replyTo.id).slice(0, 48),
    userId: replyTo.userId ? String(replyTo.userId).slice(0, 48) : null,
    displayName: String(replyTo.displayName || 'Lãnh Chúa').slice(0, 48),
    text,
  };
}

function pushAndBroadcastWorld(msg) {
  worldMessages.push(msg);
  if (worldMessages.length > MAX_WORLD_MESSAGES) {
    worldMessages.splice(0, worldMessages.length - MAX_WORLD_MESSAGES);
  }
  if (ioRef) {
    ioRef.emit('chat:world:msg', msg);
  }
  return msg;
}

async function getRandomActivePublicWorld() {
  const now = Date.now();
  if (cachedPublicWorld && now - cachedPublicWorldAt < 60000) {
    return cachedPublicWorld;
  }
  try {
    const [rows] = await pool.query(
      "SELECT id, world_number, name, mode FROM season_worlds WHERE status = 'ACTIVE' AND mode = 'PUBLIC_MATCH' ORDER BY updated_at DESC LIMIT 6",
    );
    cachedPublicWorldAt = now;
    if (rows?.length) {
      const picked = rows[Math.floor(Math.random() * rows.length)];
      cachedPublicWorld = {
        worldId: picked.id,
        worldNumber: Number(picked.world_number || 1),
        worldName: picked.name || `Chiến Khu #${picked.world_number}`,
        mode: picked.mode,
      };
      return cachedPublicWorld;
    }
  } catch { /* ignore */ }
  return null;
}

function playMiniStory() {
  if (storyRunning || !ioRef) return;
  let idx = Math.floor(Math.random() * MINI_STORIES.length);
  if (idx === lastStoryIdx) idx = (idx + 1) % MINI_STORIES.length;
  lastStoryIdx = idx;
  const script = MINI_STORIES[idx];
  storyRunning = true;

  let elapsed = 0;
  script.forEach((step, stepIndex) => {
    const p = getBotPersonaById(step.id) || pickPersona();
    const delay = stepIndex === 0 ? 0 : elapsed;
    setTimeout(() => {
      if (ioRef && (ioRef.engine?.clientsCount || 0) > 0) {
        pushAndBroadcastWorld({
          id: `wc_${crypto.randomUUID().slice(0, 10)}`,
          userId: p.id,
          displayName: p.name,
          rankIcon: p.rankIcon,
          lang: p.lang,
          text: step.text,
          invite: null,
          createdAt: new Date().toISOString(),
        });
      }
      if (stepIndex === script.length - 1) {
        storyRunning = false;
      }
    }, delay);
    elapsed += 3200 + Math.floor(Math.random() * 2800);
  });
}

async function emitAmbientBotMessage() {
  if (!ioRef || storyRunning) return;
  const connectedCount = ioRef.engine?.clientsCount || 0;
  if (connectedCount <= 0) return;

  // 35% cơ hội phát cả 1 câu chuyện mini 3–4 acc tung hứng xuyên quốc gia!
  if (Math.random() < 0.35) {
    playMiniStory();
    return;
  }

  // 50% tiếng Việt, 50% quốc tế (Anh, Nhật, Hàn, Trung, Thái, Tây Ban Nha, Pháp, Nga, Indo, Brazil)
  const p = pickPersona(null, Math.random() < 0.5 ? 'vi' : 'foreign');
  // 24% cơ hội phát Thẻ Chiêu Mộ công bằng kiểu Liên Quân (Đấu Rank hoặc Map 22 Vùng Mới 0%!)
  const shouldRecruit = Math.random() < 0.24;
  let invite = null;
  let text = '';

  if (shouldRecruit) {
    const isRank = Math.random() < 0.52;
    if (isRank) {
      const teamSize = Math.random() < 0.65 ? 2 : 3;
      invite = {
        kind: 'RECRUIT_RANK',
        rankMode: 'team',
        teamSize,
        tierReq: pickRandom(['Mọi hạng', 'Vàng+', 'Bạch Kim+']),
        slots: `1/${teamSize}`,
        hostName: p.name,
        label: `Chiêu Mộ Đấu Rank ${teamSize}v${teamSize}`,
      };
      text = p.lang === 'vi'
        ? pickRandom([
            `[CHIÊU MỘ] Thiếu đồng đội leo Rank ${teamSize}v${teamSize}, ai tay cứng bấm vào ghép ngay! 🔥`,
            `[CHIÊU MỘ] Lập đội Đấu Rank ${teamSize}v${teamSize} kiếm sao lên hạng nào anh em ⚔️`,
          ])
        : `[RECRUIT] Looking for Ranked ${teamSize}v${teamSize} teammates! Click below to queue! 🔥`;
    } else {
      invite = {
        kind: 'RECRUIT_NEW_WORLD',
        maxPlayers: 6,
        slots: '1/6',
        hostName: p.name,
        label: 'Chiêu Mộ Map 22 Vùng Mới (0%)',
      };
      text = p.lang === 'vi'
        ? pickRandom([
            '[CHIÊU MỘ] Mở Map 22 Vùng Mới tinh (công bằng từ đầu 0%), ai vào tranh bá từ đầu không? 🗺️',
            '[CHIÊU MỘ] Tuyển anh em lập Map Tranh Bá 22 Vùng Mới, không lo vào giữa chừng! ⚔️',
          ])
        : '[RECRUIT] Starting a FRESH 22-Region Conquest Map from 0%! Fair start for everyone! 🗺️';
    }
  }

  if (!text) {
    text = pickRandom(p.ambient);
  }

  pushAndBroadcastWorld({
    id: `wc_${crypto.randomUUID().slice(0, 10)}`,
    userId: p.id,
    displayName: p.name,
    rankIcon: p.rankIcon,
    lang: p.lang,
    text,
    invite,
    createdAt: new Date().toISOString(),
  });

  // 45% cơ hội có 1 acc khác nhảy vào đối đáp / cà khịa sau 3.5–7 giây!
  if (Math.random() < 0.45) {
    const banterDelay = 3500 + Math.floor(Math.random() * 3500);
    setTimeout(() => {
      if (!ioRef || (ioRef.engine?.clientsCount || 0) <= 0) return;
      const p2 = pickPersona(p.id, Math.random() < 0.55 ? (p.lang === 'vi' ? 'vi' : 'foreign') : 'any');
      const replyLine = pickRandom(p2.banter || p2.ambient);
      pushAndBroadcastWorld({
        id: `wc_${crypto.randomUUID().slice(0, 10)}`,
        userId: p2.id,
        displayName: p2.name,
        rankIcon: p2.rankIcon,
        lang: p2.lang,
        text: `@${p.name} ${replyLine}`,
        invite: null,
        createdAt: new Date().toISOString(),
      });
    }, banterDelay);
  }
}

function scheduleNextBotChatter() {
  if (botTimer) clearTimeout(botTimer);
  // Nhịp độ sôi nổi, tự nhiên (11s–21s) giống server đông người thật!
  const delayMs = 11000 + Math.floor(Math.random() * 10000);
  botTimer = setTimeout(() => {
    emitAmbientBotMessage()
      .catch(() => {})
      .finally(() => scheduleNextBotChatter());
  }, delayMs);
  if (botTimer.unref) botTimer.unref();
}

function sweepIdleChatMemory() {
  const now = Date.now();
  // 1. Dọn rate-limit cũ hơn 5 phút
  for (const [uid, ts] of lastSendAtByUser.entries()) {
    if (now - ts > 300000) lastSendAtByUser.delete(uid);
  }
  // 2. Dọn hội thoại DM im ắng quá 48h (không bao giờ đụng tới cuộc trò chuyện đang hoạt động!)
  for (const [key, thread] of dmThreads.entries()) {
    const lastTs = new Date(thread.updatedAt || 0).getTime();
    if (now - lastTs > DM_IDLE_TTL_MS) {
      dmThreads.delete(key);
      recentRepliesByThread.delete(`dm:${key}`);
    }
  }
  if (dmThreads.size > MAX_DM_THREADS) {
    const sorted = Array.from(dmThreads.entries())
      .sort((a, b) => new Date(a[1].updatedAt || 0).getTime() - new Date(b[1].updatedAt || 0).getTime());
    const removeCount = dmThreads.size - Math.floor(MAX_DM_THREADS * 0.85);
    for (let i = 0; i < removeCount; i += 1) {
      dmThreads.delete(sorted[i][0]);
      recentRepliesByThread.delete(`dm:${sorted[i][0]}`);
    }
  }
  // 3. Dọn Nhóm Chat im ắng quá 72h và không có thành viên nào đang online
  for (const [gid, g] of chatGroups.entries()) {
    const lastTs = new Date(g.updatedAt || 0).getTime();
    if (now - lastTs > GROUP_IDLE_TTL_MS) {
      let anyOnline = false;
      if (ioRef) {
        for (const m of g.members.values()) {
          if (!m.isBot && (ioRef.sockets?.adapter?.rooms?.get(`user:${m.id}`)?.size || 0) > 0) {
            anyOnline = true;
            break;
          }
        }
      }
      if (!anyOnline) chatGroups.delete(gid);
    }
  }
  if (chatGroups.size > MAX_CHAT_GROUPS) {
    const sorted = Array.from(chatGroups.entries())
      .sort((a, b) => new Date(a[1].updatedAt || 0).getTime() - new Date(b[1].updatedAt || 0).getTime());
    const removeCount = chatGroups.size - Math.floor(MAX_CHAT_GROUPS * 0.85);
    for (let i = 0; i < removeCount; i += 1) {
      chatGroups.delete(sorted[i][0]);
    }
  }
  // 4. Giữ recentRepliesByThread gọn gàng
  if (recentRepliesByThread.size > 600) {
    let toDrop = recentRepliesByThread.size - 500;
    for (const k of recentRepliesByThread.keys()) {
      recentRepliesByThread.delete(k);
      toDrop -= 1;
      if (toDrop <= 0) break;
    }
  }
  // 5. Dọn cache ký ức bot quá hạn 30 phút (dữ liệu đã lưu bền vững trong DB bot_memories)
  for (const [k, mem] of botMemoryCache.entries()) {
    if (now - Number(mem?.cachedAt || 0) > BOT_MEMORY_TTL_MS) {
      botMemoryCache.delete(k);
    }
  }
  // 6. Dọn cache hydratedUsers quá hạn 30 phút & chạy dọn DB nhẹ mỗi 6 giờ (giữ DM/Group 14 ngày, nhóm 30 ngày)
  for (const [uid, ts] of hydratedUsersAt.entries()) {
    if (now - ts > 30 * 60 * 1000) hydratedUsersAt.delete(uid);
  }
  if (now - lastDbPruneAt > 6 * 3600 * 1000) {
    lastDbPruneAt = now;
    pruneExpiredChatDb().catch(() => {});
  }
}

// ============================================================================
// 4B. LƯU BỀN VỮNG TIN NHẮN RIÊNG & NHÓM CHAT (14 NGÀY · TỐI ĐA 80 TIN/LUỒNG)
// ============================================================================
const hydratedUsersAt = new Map();
let lastDbPruneAt = 0;

async function pruneExpiredChatDb() {
  try {
    await pool.query('DELETE FROM chat_messages WHERE created_at < NOW() - INTERVAL 14 DAY');
    await pool.query('DELETE FROM chat_groups WHERE updated_at < NOW() - INTERVAL 30 DAY');
  } catch { /* ignore */ }
}

function persistChatMessage(scope, threadKey, msg) {
  if (!msg?.id || !threadKey) return;
  const senderId = msg.fromUserId || msg.userId || 'system';
  const senderName = String(msg.fromName || msg.displayName || 'Lãnh Chúa').slice(0, 64);
  const senderIcon = String(msg.fromIcon || msg.rankIcon || '⚔️').slice(0, 16);
  const peerId = msg.toUserId ? String(msg.toUserId).slice(0, 48) : null;
  const meta = {};
  if (msg.invite) meta.invite = msg.invite;
  if (msg.replyTo) meta.replyTo = msg.replyTo;
  if (msg.reactions && Object.keys(msg.reactions).length) meta.reactions = msg.reactions;
  pool.query(
    `INSERT IGNORE INTO chat_messages
      (id, scope, thread_key, sender_id, sender_name, sender_icon, peer_id, lang, text, meta_json, recalled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(msg.id).slice(0, 48),
      scope,
      String(threadKey).slice(0, 96),
      String(senderId).slice(0, 48),
      senderName,
      senderIcon,
      peerId,
      String(msg.lang || 'vi').slice(0, 12),
      String(msg.text || '').slice(0, 320),
      Object.keys(meta).length ? JSON.stringify(meta) : null,
      msg.recalled ? 1 : 0,
      new Date(msg.createdAt || Date.now()),
    ],
  ).catch(() => {});
}

function persistChatMessageState(msg) {
  if (!msg?.id) return;
  const meta = {};
  if (msg.invite) meta.invite = msg.invite;
  if (msg.replyTo) meta.replyTo = msg.replyTo;
  if (msg.reactions && Object.keys(msg.reactions).length) meta.reactions = msg.reactions;
  pool.query(
    'UPDATE chat_messages SET text = ?, meta_json = ?, recalled = ? WHERE id = ?',
    [
      String(msg.text || '').slice(0, 320),
      Object.keys(meta).length ? JSON.stringify(meta) : null,
      msg.recalled ? 1 : 0,
      String(msg.id).slice(0, 48),
    ],
  ).catch(() => {});
}

function persistChatGroup(g) {
  if (!g?.id) return;
  const membersArr = Array.from(g.members.values());
  pool.query(
    `INSERT INTO chat_groups (id, code, name, avatar_icon, avatar_url, owner_id, members_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       avatar_icon = VALUES(avatar_icon),
       avatar_url = VALUES(avatar_url),
       members_json = VALUES(members_json),
       updated_at = VALUES(updated_at)`,
    [
      g.id,
      g.code,
      String(g.name || 'Nhóm').slice(0, 64),
      String(g.avatarIcon || '👥').slice(0, 16),
      g.avatarUrl || null,
      g.ownerId,
      JSON.stringify(membersArr),
      new Date(g.createdAt || Date.now()),
      new Date(g.updatedAt || Date.now()),
    ],
  ).catch(() => {});
}

function deleteChatGroupFromDb(groupId) {
  if (!groupId) return;
  pool.query('DELETE FROM chat_groups WHERE id = ?', [groupId]).catch(() => {});
  pool.query("DELETE FROM chat_messages WHERE scope = 'GROUP' AND thread_key = ?", [groupId]).catch(() => {});
}

function parseMetaSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try { return JSON.parse(String(raw)); } catch { return {}; }
}

export async function hydrateUserChatFromDb(userId) {
  if (!userId) return;
  const now = Date.now();
  const prevAt = hydratedUsersAt.get(userId) || 0;
  if (now - prevAt < 60000) return;
  hydratedUsersAt.set(userId, now);

  try {
    // 1. Nạp lại các cuộc trò chuyện DM gần đây của user (trong 14 ngày)
    const [dmRows] = await pool.query(
      `SELECT id, thread_key, sender_id, sender_name, sender_icon, peer_id, lang, text, meta_json, recalled, created_at
       FROM chat_messages
       WHERE scope = 'DM'
         AND (sender_id = ? OR peer_id = ?)
         AND created_at >= NOW() - INTERVAL 14 DAY
       ORDER BY created_at DESC
       LIMIT 240`,
      [userId, userId],
    );
    if (dmRows?.length) {
      const byThread = new Map();
      for (const r of dmRows) {
        if (!byThread.has(r.thread_key)) byThread.set(r.thread_key, []);
        byThread.get(r.thread_key).push(r);
      }
      for (const [tKey, rows] of byThread.entries()) {
        if (dmThreads.has(tKey) && dmThreads.get(tKey).messages.length >= rows.length) continue;
        rows.reverse();
        const parts = tKey.split('__');
        const otherId = parts.find((p) => p !== userId) || parts[0];
        const botPeer = getBotPersonaById(otherId);
        const existing = dmThreads.get(tKey);
        const participants = existing ? existing.participants : new Map();
        if (!participants.has(userId)) {
          const selfRow = rows.find((r) => r.sender_id === userId);
          participants.set(userId, {
            id: userId,
            displayName: selfRow?.sender_name || 'Lãnh Chúa',
            rankIcon: '⚔️',
            isBot: false,
          });
        }
        if (!participants.has(otherId)) {
          const otherRow = rows.find((r) => r.sender_id === otherId);
          participants.set(otherId, botPeer
            ? { id: botPeer.id, displayName: botPeer.name, rankIcon: botPeer.rankIcon, isBot: true }
            : { id: otherId, displayName: otherRow?.sender_name || 'Lãnh Chúa', rankIcon: otherRow?.sender_icon || '⚔️', isBot: false });
        }
        const hydratedMsgs = rows.slice(-80).map((r) => {
          const meta = parseMetaSafe(r.meta_json);
          return {
            id: r.id,
            threadId: tKey,
            fromUserId: r.sender_id,
            fromName: r.sender_name,
            fromIcon: r.sender_icon || '⚔️',
            toUserId: r.peer_id || (r.sender_id === userId ? otherId : userId),
            lang: r.lang || 'vi',
            text: r.recalled ? '' : (r.text || ''),
            invite: r.recalled ? null : (meta.invite || null),
            replyTo: r.recalled ? null : (meta.replyTo || null),
            reactions: r.recalled ? {} : (meta.reactions || undefined),
            recalled: Boolean(r.recalled),
            createdAt: new Date(r.created_at).toISOString(),
          };
        });
        dmThreads.set(tKey, {
          id: tKey,
          participants,
          messages: hydratedMsgs,
          updatedAt: hydratedMsgs[hydratedMsgs.length - 1]?.createdAt || new Date().toISOString(),
        });
      }
    }

    // 2. Nạp lại các Nhóm Chat mà user là thành viên
    const [grpRows] = await pool.query(
      `SELECT id, code, name, avatar_icon, avatar_url, owner_id, members_json, created_at, updated_at
       FROM chat_groups
       WHERE updated_at >= NOW() - INTERVAL 30 DAY
       ORDER BY updated_at DESC
       LIMIT 120`,
    );
    for (const gr of grpRows || []) {
      const mList = parseMetaSafe(gr.members_json);
      if (!Array.isArray(mList) || !mList.some((m) => m?.id === userId)) continue;
      if (chatGroups.has(gr.id)) continue;
      const membersMap = new Map();
      for (const m of mList) {
        if (m?.id) membersMap.set(m.id, m);
      }
      const [gMsgRows] = await pool.query(
        `SELECT id, sender_id, sender_name, sender_icon, lang, text, meta_json, recalled, created_at
         FROM chat_messages
         WHERE scope = 'GROUP' AND thread_key = ? AND created_at >= NOW() - INTERVAL 14 DAY
         ORDER BY created_at DESC
         LIMIT 80`,
        [gr.id],
      );
      const msgs = (gMsgRows || []).reverse().map((r) => {
        const meta = parseMetaSafe(r.meta_json);
        return {
          id: r.id,
          groupId: gr.id,
          userId: r.sender_id,
          displayName: r.sender_name,
          rankIcon: r.sender_icon || '⚔️',
          lang: r.lang || 'vi',
          text: r.recalled ? '' : (r.text || ''),
          invite: r.recalled ? null : (meta.invite || null),
          replyTo: r.recalled ? null : (meta.replyTo || null),
          reactions: r.recalled ? {} : (meta.reactions || undefined),
          recalled: Boolean(r.recalled),
          createdAt: new Date(r.created_at).toISOString(),
        };
      });
      chatGroups.set(gr.id, {
        id: gr.id,
        code: gr.code,
        name: gr.name,
        avatarIcon: gr.avatar_icon || '👥',
        avatarUrl: gr.avatar_url || null,
        ownerId: gr.owner_id,
        members: membersMap,
        messages: msgs,
        createdAt: new Date(gr.created_at).toISOString(),
        updatedAt: new Date(gr.updated_at).toISOString(),
      });
    }
  } catch { /* fallback silently to RAM */ }
}

export function attachWorldChatIO(io) {
  ioRef = io;
  if (!cleanupTimer) {
    cleanupTimer = setInterval(sweepIdleChatMemory, CLEANUP_INTERVAL_MS);
    if (cleanupTimer.unref) cleanupTimer.unref();
  }
  if (!worldMessages.length) {
    const now = Date.now();
    const seeds = [
      { id: 'u_minh_quan', text: 'Kinh Châu hôm nay gió hơi to, hay tại hào quang nhân vật chính của mình sáng quá nhỉ 😎', ago: 240000 },
      { id: 'u_ngoc_han', text: '@Minh Quân Gáy vừa thôi ông bạn, hôm qua gặp kỵ binh em chạy té khói còn gì 💅', ago: 205000 },
      { id: 'u_alex_tactics', text: 'Whoa this server is so active! Any Asia or EU players want to form a mega alliance? 🌍', ago: 165000 },
      { id: 'u_kenji_sama', text: '@Alex_Tactics いいね！同盟組もうぜ！俺は騎兵で突撃する⚔️', ago: 135000 },
      { id: 'u_minho_kr', text: '@Alex_Tactics @Kenji_Sama 저도 껴주세요! 지금 3연승 중이라 자신 있습니다 🔥', ago: 102000 },
      { id: 'u_longge_88', text: '国际联军成立了哈哈！算我一个，我帮你们守后方 🐉', ago: 74000 },
      { id: 'u_carlos_elcid', text: '¡Amigos! ¿Alguien quiere jugar 2v2 ahora mismo? Mi caballería es imparable 🐎', ago: 48000 },
      { id: 'u_khong_minh', text: 'Bấm vào tên bất kỳ ai (cả bạn quốc tế) để Kết bạn, Nhắn riêng hoặc kéo vào Nhóm nhé anh em! 🔮', ago: 20000 },
    ];
    seeds.forEach((s, i) => {
      const p = getBotPersonaById(s.id) || BOT_PERSONAS[0];
      worldMessages.push({
        id: `wc_seed_${i + 1}`,
        userId: p.id,
        displayName: p.name,
        rankIcon: p.rankIcon,
        lang: p.lang,
        text: s.text,
        invite: null,
        createdAt: new Date(now - s.ago).toISOString(),
      });
    });
  }
  if (!botTimer) scheduleNextBotChatter();
}

export function postSystemWorldAnnouncement(text, authorName = 'Quản Trị Hệ Thống') {
  const cleanText = String(text || '').trim().slice(0, 320);
  if (!cleanText) return { ok: false, error: 'Nội dung thông báo không được để trống.' };
  const msg = {
    id: crypto.randomUUID(),
    userId: 'system',
    username: 'system',
    displayName: `👑 ${String(authorName || 'Quản Trị Hệ Thống').slice(0, 48)}`,
    rankIcon: '📢',
    isBot: false,
    isSystem: true,
    lang: 'vi',
    text: cleanText,
    invite: null,
    replyTo: null,
    reactions: {},
    recalled: false,
    createdAt: new Date().toISOString(),
  };
  worldMessages.push(msg);
  if (worldMessages.length > MAX_WORLD_MESSAGES) {
    worldMessages.splice(0, worldMessages.length - MAX_WORLD_MESSAGES);
  }
  if (ioRef) ioRef.emit('chat:world:msg', msg);
  return { ok: true, message: msg };
}

export function getRecentWorldMessages(limit = 65) {
  return worldMessages.slice(-Math.min(MAX_WORLD_MESSAGES, Math.max(1, limit)));
}

function buildSmartReply(cleanText, hasInvite) {
  const lower = cleanText.toLowerCase();
  if (hasInvite || /ai chơi|rủ|chơi chung|vào map|solo|2v2|kèo|tạo phòng|rank|ghép|play|alliance/.test(lower)) {
    const p = pickRandom([
      getBotPersonaById('u_bao_long'),
      getBotPersonaById('u_minh_quan'),
      getBotPersonaById('u_alex_tactics'),
      getBotPersonaById('u_duc_manh'),
    ].filter(Boolean));
    const text = p.lang === 'en'
      ? 'Count me in! Add me as a friend or drop the map invite, let us roll! ⚔️'
      : pickRandom([
          'Có tôi nè! Gửi Map hoặc bấm kết bạn rồi kéo vào nhóm chiến luôn cho nóng ⚔️',
          'Kèo này thơm đấy, đợi tôi 3 giây lên ngựa là lao vào gánh ngay 🔥',
          'Chơi luôn bác ơi! Bác đánh cánh trái tôi bọc cánh phải cho tụi nó khỏi chạy!',
        ]);
    return { persona: p, text, wantsInvite: !hasInvite };
  }
  if (/kết bạn|kb|add|nhóm|group|bang/.test(lower)) {
    const p = pickRandom([
      getBotPersonaById('u_tran_khanh'),
      getBotPersonaById('u_phuong_linh'),
      getBotPersonaById('u_sarah_storm'),
      getBotPersonaById('u_ploy_bkk'),
    ].filter(Boolean));
    const text = p.lang === 'vi'
      ? pickRandom([
          'Bấm thẳng vào tên tôi trên chat rồi chọn Kết Bạn hoặc Mời Vào Nhóm đi bạn ơi! 🤝',
          'Cho tôi 1 slot bạn bè với, tối nay tụi mình lập nhóm đánh hội đồng nhé ✨',
        ])
      : pickRandom(p.dmReplies || p.ambient);
    return { persona: p, text, wantsInvite: false };
  }
  if (/thua|cay|lag|bị loại|khó quá|mất thành/.test(lower)) {
    const p = pickRandom([
      getBotPersonaById('u_lao_hac'),
      getBotPersonaById('u_khong_minh'),
      getBotPersonaById('u_hai_dang'),
    ].filter(Boolean));
    return {
      persona: p,
      text: pickRandom([
        'Thương bác quá, hôm qua em cũng mất thành chính lúc đi lấy trà sữa 😭',
        'Binh pháp dạy rồi: Thua keo này ta... mở Map mới làm lại, sợ gì bác ơi 🔮',
        'Đừng buồn bác, lát kéo em vào nhóm tụi mình đi phục thù!',
      ]),
      wantsInvite: false,
    };
  }
  if (/bot|ai |máy|người thật/.test(lower)) {
    const p = pickRandom([
      getBotPersonaById('u_minh_quan'),
      getBotPersonaById('u_ngoc_han'),
      getBotPersonaById('u_hai_dang'),
    ].filter(Boolean));
    return {
      persona: p,
      text: pickRandom([
        'Gì mà nghi ngờ dữ vậy ông bạn, tay tôi đang gõ phím mỏi nhừ đây nè 😂',
        'Nói ai máy móc đấy? Vào Map solo xem máy hay người nhé 💅',
        'Ủa tui người thật mà, đang vừa ăn mì vừa chơi game nè 😅',
      ]),
      wantsInvite: false,
    };
  }
  if (/chào|hello|hi |hé lô|alo|xin chào/.test(lower)) {
    const p = pickRandom([
      getBotPersonaById('u_phuong_linh'),
      getBotPersonaById('u_sarah_storm'),
      getBotPersonaById('u_yuki_hime'),
      getBotPersonaById('u_carlos_elcid'),
    ].filter(Boolean));
    const text = p.lang === 'vi'
      ? 'Chào lãnh chúa! Hôm nay định thống nhất Map hay vào tám chuyện kết bạn cho vui thế 😄'
      : pickRandom(p.dmReplies || p.ambient);
    return { persona: p, text, wantsInvite: false };
  }
  const p = pickPersona(null, Math.random() < 0.6 ? 'vi' : 'foreign');
  return { persona: p, text: pickRandom(p.banter || p.ambient), wantsInvite: false };
}

export function postUserWorldMessage(user, { text = '', invite = null, replyTo = null } = {}) {
  if (!user?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const cleanText = String(text || '').trim().slice(0, 260);
  if (!cleanText) return { ok: false, error: 'Nội dung tin nhắn trống.' };

  const now = Date.now();
  const prev = lastSendAtByUser.get(user.id) || 0;
  if (now - prev < USER_RATE_LIMIT_MS) {
    return { ok: false, error: 'Bạn nhắn hơi nhanh, chờ 1 giây nhé.' };
  }
  lastSendAtByUser.set(user.id, now);

  const safeInvite = sanitizeInvite(invite);
  const safeReplyTo = sanitizeReplyTo(replyTo);
  const msg = pushAndBroadcastWorld({
    id: `wc_${crypto.randomUUID().slice(0, 10)}`,
    userId: user.id,
    displayName: user.displayName || user.username || 'Lãnh Chúa',
    rankIcon: '⚔️',
    lang: detectQuickLang(cleanText),
    text: cleanText,
    invite: safeInvite,
    replyTo: safeReplyTo,
    createdAt: new Date().toISOString(),
  });

  // Nếu người chơi bấm trả lời trực tiếp tin nhắn của 1 AI -> chính AI đó trả lời lại và trích dẫn tin nhắn của bạn!
  const repliedBot = safeReplyTo?.userId ? getBotPersonaById(safeReplyTo.userId) : null;
  const lower = cleanText.toLowerCase();
  const strongTrigger = Boolean(repliedBot) || Boolean(safeInvite) || /ai chơi|rủ|chơi chung|vào map|solo|2v2|kèo|rank|chào|hello|hi |alo|kết bạn|nhóm|bot|thua|cay|haha|play/.test(lower);
  if (strongTrigger || Math.random() < 0.6) {
    const replyDelay = 1800 + Math.floor(Math.random() * 2400);
    setTimeout(async () => {
      const persona = repliedBot || buildSmartReply(cleanText, Boolean(safeInvite)).persona;
      const generated = await generateHumanReply({
        persona,
        threadKey: `world:${persona.id}`,
        userText: cleanText,
        historyMessages: worldMessages.slice(-8),
        userId: user.id,
        userDisplayName: user.displayName || user.username,
      });
      pushAndBroadcastWorld({
        id: `wc_${crypto.randomUUID().slice(0, 10)}`,
        userId: persona.id,
        displayName: persona.name,
        rankIcon: persona.rankIcon,
        lang: persona.lang,
        text: generated.text,
        invite: generated.invite,
        replyTo: { id: msg.id, userId: msg.userId, displayName: msg.displayName, text: msg.text.slice(0, 100) },
        createdAt: new Date().toISOString(),
      });

      if (strongTrigger && Math.random() < 0.45) {
        setTimeout(() => {
          const p2 = pickPersona(persona.id, 'any');
          pushAndBroadcastWorld({
            id: `wc_${crypto.randomUUID().slice(0, 10)}`,
            userId: p2.id,
            displayName: p2.name,
            rankIcon: p2.rankIcon,
            lang: p2.lang,
            text: pickRandom(p2.banter || p2.ambient),
            invite: null,
            createdAt: new Date().toISOString(),
          });
        }, 2800 + Math.floor(Math.random() * 2500));
      }
    }, replyDelay);
  }

  return { ok: true, message: msg };
}

// ============================================================================
// 4. HỆ THỐNG DỊCH TIN NHẮN (PRESET 0MS + LRU CACHE + GOOGLE TRANSLATE FREE)
// ============================================================================
const SUPPORTED_TARGET_LANGS = new Set(['vi', 'en', 'ja', 'ko', 'zh', 'th', 'es', 'fr', 'ru', 'id', 'pt']);

export async function translateMessageText({ text = '', targetLang = 'vi' } = {}) {
  const clean = String(text || '').trim().slice(0, 400);
  const tl = SUPPORTED_TARGET_LANGS.has(targetLang) ? targetLang : 'vi';
  if (!clean) return { ok: false, error: 'Không có nội dung để dịch.' };

  if (tl === 'vi' && PRESET_VI_TRANSLATIONS[clean]) {
    return {
      ok: true,
      translatedText: PRESET_VI_TRANSLATIONS[clean],
      detectedLang: detectQuickLang(clean),
      targetLang: tl,
      cached: true,
    };
  }

  const cacheKey = `${tl}|${clean}`;
  if (translateCache.has(cacheKey)) {
    return { ok: true, ...translateCache.get(cacheKey), targetLang: tl, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(clean)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const parts = Array.isArray(data?.[0]) ? data[0].map((seg) => seg?.[0] || '').join('') : '';
    const detectedLang = typeof data?.[2] === 'string' ? data[2] : detectQuickLang(clean);
    const translatedText = String(parts || '').trim() || clean;

    if (translateCache.size >= MAX_TRANSLATE_CACHE) {
      const oldestKey = translateCache.keys().next().value;
      if (oldestKey) translateCache.delete(oldestKey);
    }
    translateCache.set(cacheKey, { translatedText, detectedLang });
    return { ok: true, translatedText, detectedLang, targetLang: tl, cached: false };
  } catch {
    return {
      ok: false,
      error: 'Tạm thời chưa kết nối được máy chủ dịch, bạn thử lại sau giây lát nhé.',
      detectedLang: detectQuickLang(clean),
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 5. NHẮN TIN RIÊNG 1-1 (DIRECT MESSAGES — REALTIME + AI TRẢ LỜI THÔNG MINH)
// ============================================================================
function getDmKey(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join('__');
}

function getOrCreateDmThread(userA, userB) {
  const key = getDmKey(userA.id, userB.id);
  let thread = dmThreads.get(key);
  if (!thread) {
    thread = {
      id: key,
      participants: new Map(),
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    dmThreads.set(key, thread);
  }
  thread.participants.set(userA.id, {
    id: userA.id,
    displayName: userA.displayName || userA.username || 'Lãnh Chúa',
    rankIcon: userA.rankIcon || '⚔️',
    isBot: Boolean(userA.isBot),
  });
  thread.participants.set(userB.id, {
    id: userB.id,
    displayName: userB.displayName || userB.username || 'Lãnh Chúa',
    rankIcon: userB.rankIcon || '⚔️',
    isBot: Boolean(userB.isBot),
  });
  return thread;
}

export function listDmThreadsForUser(userId) {
  const result = [];
  for (const thread of dmThreads.values()) {
    if (!thread.participants.has(userId)) continue;
    let peer = null;
    for (const [pid, info] of thread.participants.entries()) {
      if (pid !== userId) { peer = info; break; }
    }
    if (!peer) continue;
    const lastMsg = thread.messages[thread.messages.length - 1] || null;
    result.push({
      threadId: thread.id,
      peer,
      lastMessage: lastMsg,
      updatedAt: thread.updatedAt,
    });
  }
  result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return result;
}

export function getDmHistory(userId, peerId) {
  const thread = dmThreads.get(getDmKey(userId, peerId));
  return thread ? thread.messages.slice(-MAX_THREAD_MESSAGES) : [];
}

export function sendDirectMessage(sender, { peerId, peerName, peerIcon = '⚔️', text = '', invite = null, replyTo = null } = {}) {
  if (!sender?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const targetId = String(peerId || '').trim();
  if (!targetId || targetId === sender.id) return { ok: false, error: 'Người nhận không hợp lệ.' };
  const cleanText = String(text || '').trim().slice(0, 280);
  if (!cleanText) return { ok: false, error: 'Tin nhắn trống.' };

  const botPeer = getBotPersonaById(targetId);
  const peerInfo = botPeer
    ? { id: botPeer.id, displayName: botPeer.name, rankIcon: botPeer.rankIcon, isBot: true }
    : { id: targetId, displayName: String(peerName || 'Lãnh Chúa').slice(0, 48), rankIcon: peerIcon || '⚔️', isBot: false };

  const thread = getOrCreateDmThread(
    { id: sender.id, displayName: sender.displayName || sender.username || 'Lãnh Chúa', rankIcon: '⚔️', isBot: false },
    peerInfo,
  );

  const msg = {
    id: `dm_${crypto.randomUUID().slice(0, 10)}`,
    threadId: thread.id,
    fromUserId: sender.id,
    fromName: sender.displayName || sender.username || 'Lãnh Chúa',
    fromIcon: '⚔️',
    toUserId: peerInfo.id,
    lang: detectQuickLang(cleanText),
    text: cleanText,
    invite: sanitizeInvite(invite),
    replyTo: sanitizeReplyTo(replyTo),
    createdAt: new Date().toISOString(),
  };

  thread.messages.push(msg);
  if (thread.messages.length > MAX_THREAD_MESSAGES) {
    thread.messages.splice(0, thread.messages.length - MAX_THREAD_MESSAGES);
  }
  thread.updatedAt = msg.createdAt;
  persistChatMessage('DM', thread.id, msg);

  if (ioRef) {
    ioRef.to(`user:${sender.id}`).emit('chat:dm:msg', { msg, peer: peerInfo });
    if (!peerInfo.isBot) {
      ioRef.to(`user:${peerInfo.id}`).emit('chat:dm:msg', {
        msg,
        peer: { id: sender.id, displayName: msg.fromName, rankIcon: '⚔️', isBot: false },
      });
    }
  }

  if (botPeer) {
    const pres = getBotPresence(botPeer.id);
    // Nếu đang Offline: 65% im lặng như người thật đang off, 35% online lại chậm sau 10–18s!
    if (!pres.isOnline && Math.random() < 0.65) {
      return { ok: true, message: msg, threadId: thread.id };
    }
    // Nhịp rep tự nhiên: lúc rep nhanh (2–4.5s), lúc bận đánh rep chậm hơn (5–11s), nếu vừa onl lại thì 10–18s
    const delay = !pres.isOnline
      ? 10000 + Math.floor(Math.random() * 8000)
      : Math.random() < 0.6
        ? 2000 + Math.floor(Math.random() * 2600)
        : 5200 + Math.floor(Math.random() * 5800);
    setTimeout(async () => {
      const generated = await generateHumanReply({
        persona: botPeer,
        threadKey: `dm:${thread.id}`,
        userText: cleanText,
        historyMessages: thread.messages.slice(-8),
        userId: sender.id,
        userDisplayName: sender.displayName || sender.username,
      });
      const replyMsg = {
        id: `dm_${crypto.randomUUID().slice(0, 10)}`,
        threadId: thread.id,
        fromUserId: botPeer.id,
        fromName: botPeer.name,
        fromIcon: botPeer.rankIcon,
        toUserId: sender.id,
        lang: botPeer.lang,
        text: generated.text,
        invite: generated.invite,
        createdAt: new Date().toISOString(),
      };
      thread.messages.push(replyMsg);
      if (thread.messages.length > MAX_THREAD_MESSAGES) {
        thread.messages.splice(0, thread.messages.length - MAX_THREAD_MESSAGES);
      }
      thread.updatedAt = replyMsg.createdAt;
      persistChatMessage('DM', thread.id, replyMsg);
      if (ioRef) {
        ioRef.to(`user:${sender.id}`).emit('chat:dm:msg', { msg: replyMsg, peer: peerInfo });
      }
    }, delay);
  }

  return { ok: true, message: msg, threadId: thread.id };
}

// ============================================================================
// 6. NHÓM CHAT (TẠO NHÓM, MỜI BẠN/BOT, THAM GIA BẰNG MÃ, RỜI NHÓM)
// ============================================================================
function serializeGroup(g) {
  return {
    id: g.id,
    code: g.code,
    name: g.name,
    avatarIcon: g.avatarIcon || '👥',
    avatarUrl: g.avatarUrl || null,
    ownerId: g.ownerId,
    members: Array.from(g.members.values()),
    lastMessage: g.messages[g.messages.length - 1] || null,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

function broadcastGroupUpdate(g) {
  if (!ioRef) return;
  const payload = serializeGroup(g);
  for (const member of g.members.values()) {
    if (!member.isBot) {
      ioRef.to(`user:${member.id}`).emit('chat:group:updated', payload);
    }
  }
}

export function listGroupsForUser(userId) {
  const list = [];
  for (const g of chatGroups.values()) {
    if (g.members.has(userId)) {
      list.push(serializeGroup(g));
    }
  }
  list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return list;
}

export function createChatGroup(owner, { name = '', initialMembers = [] } = {}) {
  if (!owner?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const cleanName = String(name || '').trim().slice(0, 48);
  if (cleanName.length < 2) return { ok: false, error: 'Tên nhóm cần ít nhất 2 ký tự.' };

  const id = `grp_${crypto.randomUUID().slice(0, 10)}`;
  const code = `NH${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const members = new Map();
  members.set(owner.id, {
    id: owner.id,
    displayName: owner.displayName || owner.username || 'Lãnh Chúa',
    rankIcon: '👑',
    isBot: false,
  });

  if (Array.isArray(initialMembers)) {
    for (const m of initialMembers.slice(0, 15)) {
      const mid = String(m?.id || m?.userId || '').trim();
      if (!mid || mid === owner.id) continue;
      const bot = getBotPersonaById(mid);
      if (bot) {
        members.set(bot.id, { id: bot.id, displayName: bot.name, rankIcon: bot.rankIcon, isBot: true });
      } else {
        members.set(mid, {
          id: mid,
          displayName: String(m.displayName || m.username || 'Thành viên').slice(0, 48),
          rankIcon: m.rankIcon || '⚔️',
          isBot: Boolean(m.isBot),
        });
      }
    }
  }

  const group = {
    id,
    code,
    name: cleanName,
    avatarIcon: '👥',
    avatarUrl: null,
    ownerId: owner.id,
    members,
    messages: [
      {
        id: `gm_${crypto.randomUUID().slice(0, 10)}`,
        groupId: id,
        userId: 'system',
        displayName: 'Hệ Thống',
        rankIcon: '📢',
        lang: 'vi',
        text: `${owner.displayName || owner.username} đã lập nhóm "${cleanName}" (Mã mời: ${code}).`,
        invite: null,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  chatGroups.set(id, group);
  persistChatGroup(group);
  persistChatMessage('GROUP', group.id, group.messages[0]);
  broadcastGroupUpdate(group);
  return { ok: true, group: serializeGroup(group) };
}

export async function updateChatGroup(user, { groupId, name = null, avatarIcon = null, avatarUrl = undefined } = {}) {
  if (!user?.id || !groupId) return { ok: false, error: 'Thiếu thông tin nhóm.' };
  let g = chatGroups.get(groupId);
  if (!g) {
    await hydrateUserChatFromDb(user.id);
    g = chatGroups.get(groupId);
  }
  if (!g || !g.members.has(user.id)) return { ok: false, error: 'Không tìm thấy nhóm.' };
  if (g.ownerId !== user.id) return { ok: false, error: 'Chỉ chủ nhóm mới có quyền tùy chỉnh nhóm.' };

  const changes = [];
  if (typeof name === 'string') {
    const cleanName = name.trim().slice(0, 48);
    if (cleanName.length < 2) return { ok: false, error: 'Tên nhóm cần ít nhất 2 ký tự.' };
    if (cleanName !== g.name) {
      g.name = cleanName;
      changes.push(`đổi tên thành "${cleanName}"`);
    }
  }
  if (typeof avatarIcon === 'string' && avatarIcon.trim()) {
    const cleanIcon = avatarIcon.trim().slice(0, 8);
    if (cleanIcon !== g.avatarIcon) {
      g.avatarIcon = cleanIcon;
      changes.push(`đổi biểu tượng thành ${cleanIcon}`);
    }
  }
  if (avatarUrl !== undefined) {
    if (avatarUrl === null || avatarUrl === '') {
      if (g.avatarUrl) {
        g.avatarUrl = null;
        changes.push('gỡ ảnh đại diện nhóm');
      }
    } else if (typeof avatarUrl === 'string' && /^data:image\/(webp|jpeg|jpg|png);base64,/i.test(avatarUrl) && avatarUrl.length <= 32000) {
      g.avatarUrl = avatarUrl;
      changes.push('cập nhật ảnh đại diện nhóm');
    } else {
      return { ok: false, error: 'Ảnh nhóm không hợp lệ hoặc vượt quá giới hạn nhẹ (<24KB).' };
    }
  }

  if (changes.length) {
    const now = new Date().toISOString();
    const sysMsg = {
      id: `gm_${crypto.randomUUID().slice(0, 10)}`,
      groupId: g.id,
      userId: 'system',
      displayName: 'Hệ Thống',
      rankIcon: '⚙️',
      lang: 'vi',
      text: `${user.displayName || user.username} đã ${changes.join(', ')}.`,
      invite: null,
      createdAt: now,
    };
    g.messages.push(sysMsg);
    if (g.messages.length > MAX_THREAD_MESSAGES) {
      g.messages.splice(0, g.messages.length - MAX_THREAD_MESSAGES);
    }
    g.updatedAt = now;
    persistChatGroup(g);
    persistChatMessage('GROUP', g.id, sysMsg);
    broadcastGroupUpdate(g);
    if (ioRef) {
      for (const m of g.members.values()) {
        if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', sysMsg);
      }
    }
  }
  return { ok: true, group: serializeGroup(g) };
}

export async function deleteChatGroup(user, { groupId } = {}) {
  if (!user?.id || !groupId) return { ok: false, error: 'Thiếu mã nhóm.' };
  let g = chatGroups.get(groupId);
  if (!g) {
    await hydrateUserChatFromDb(user.id);
    g = chatGroups.get(groupId);
  }
  if (!g) {
    // Nhóm cũ tạo trước khi server restart hoặc đã bị xóa -> dọn sạch khỏi DB (nếu là chủ nhóm) và cho phép client gỡ khỏi danh sách
    try {
      const [rows] = await pool.query('SELECT owner_id FROM chat_groups WHERE id = ? LIMIT 1', [groupId]);
      if (rows?.length && rows[0].owner_id !== user.id) {
        return { ok: false, error: 'Chỉ chủ nhóm mới có quyền giải tán nhóm.' };
      }
      if (rows?.length) deleteChatGroupFromDb(groupId);
    } catch { /* ignore */ }
    return { ok: true, deleted: true, groupId };
  }
  if (!g.members.has(user.id) || g.ownerId !== user.id) {
    return { ok: false, error: 'Chỉ chủ nhóm mới có quyền giải tán nhóm.' };
  }

  const memberIds = Array.from(g.members.values()).filter((m) => !m.isBot).map((m) => m.id);
  const groupName = g.name;
  chatGroups.delete(groupId);
  deleteChatGroupFromDb(groupId);

  if (ioRef) {
    for (const uid of memberIds) {
      ioRef.to(`user:${uid}`).emit('chat:group:deleted', { groupId, groupName });
    }
  }
  return { ok: true, deleted: true, groupId };
}

export function joinChatGroupByCode(user, { code = '' } = {}) {
  if (!user?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return { ok: false, error: 'Vui lòng nhập mã nhóm.' };

  let target = null;
  for (const g of chatGroups.values()) {
    if (g.code === cleanCode) { target = g; break; }
  }
  if (!target) return { ok: false, error: `Không tìm thấy nhóm có mã ${cleanCode}.` };

  if (!target.members.has(user.id)) {
    target.members.set(user.id, {
      id: user.id,
      displayName: user.displayName || user.username || 'Lãnh Chúa',
      rankIcon: '⚔️',
      isBot: false,
    });
    const sysMsg = {
      id: `gm_${crypto.randomUUID().slice(0, 10)}`,
      groupId: target.id,
      userId: 'system',
      displayName: 'Hệ Thống',
      rankIcon: '📢',
      lang: 'vi',
      text: `${user.displayName || user.username} vừa tham gia nhóm!`,
      invite: null,
      createdAt: new Date().toISOString(),
    };
    target.messages.push(sysMsg);
    target.updatedAt = sysMsg.createdAt;
    broadcastGroupUpdate(target);
    if (ioRef) {
      for (const m of target.members.values()) {
        if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', sysMsg);
      }
    }
  }
  return { ok: true, group: serializeGroup(target), messages: target.messages.slice(-MAX_THREAD_MESSAGES) };
}

export function inviteToChatGroup(inviter, { groupId, targetId, targetName, targetIcon = '⚔️' } = {}) {
  const g = chatGroups.get(groupId);
  if (!g || !g.members.has(inviter?.id)) return { ok: false, error: 'Bạn không thuộc nhóm này.' };
  const tid = String(targetId || '').trim();
  if (!tid) return { ok: false, error: 'Thiếu người được mời.' };
  if (g.members.has(tid)) return { ok: true, alreadyMember: true, group: serializeGroup(g) };

  const bot = getBotPersonaById(tid);
  const memberObj = bot
    ? { id: bot.id, displayName: bot.name, rankIcon: bot.rankIcon, isBot: true }
    : { id: tid, displayName: String(targetName || 'Thành viên').slice(0, 48), rankIcon: targetIcon || '⚔️', isBot: false };

  g.members.set(memberObj.id, memberObj);
  const sysMsg = {
    id: `gm_${crypto.randomUUID().slice(0, 10)}`,
    groupId: g.id,
    userId: 'system',
    displayName: 'Hệ Thống',
    rankIcon: '📢',
    lang: 'vi',
    text: `${inviter.displayName || inviter.username} đã thêm ${memberObj.displayName} vào nhóm.`,
    invite: null,
    createdAt: new Date().toISOString(),
  };
  g.messages.push(sysMsg);
  g.updatedAt = sysMsg.createdAt;
  broadcastGroupUpdate(g);
  if (ioRef) {
    for (const m of g.members.values()) {
      if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', sysMsg);
    }
  }

  if (bot) {
    setTimeout(() => {
      if (!g.members.has(bot.id)) return;
      const hiMsg = {
        id: `gm_${crypto.randomUUID().slice(0, 10)}`,
        groupId: g.id,
        userId: bot.id,
        displayName: bot.name,
        rankIcon: bot.rankIcon,
        lang: bot.lang,
        text: pickRandom(bot.groupReplies || bot.dmReplies || bot.ambient),
        invite: null,
        createdAt: new Date().toISOString(),
      };
      g.messages.push(hiMsg);
      g.updatedAt = hiMsg.createdAt;
      if (ioRef) {
        for (const m of g.members.values()) {
          if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', hiMsg);
        }
      }
    }, 1800);
  }

  return { ok: true, group: serializeGroup(g) };
}

export function leaveChatGroup(user, { groupId } = {}) {
  const g = chatGroups.get(groupId);
  if (!g || !g.members.has(user?.id)) return { ok: false, error: 'Không tìm thấy nhóm.' };
  g.members.delete(user.id);
  const realLeft = Array.from(g.members.values()).filter((m) => !m.isBot);
  if (!realLeft.length) {
    chatGroups.delete(groupId);
    deleteChatGroupFromDb(groupId);
    return { ok: true, deleted: true };
  }
  const sysMsg = {
    id: `gm_${crypto.randomUUID().slice(0, 10)}`,
    groupId: g.id,
    userId: 'system',
    displayName: 'Hệ Thống',
    rankIcon: '📢',
    lang: 'vi',
    text: `${user.displayName || user.username} đã rời nhóm.`,
    invite: null,
    createdAt: new Date().toISOString(),
  };
  g.messages.push(sysMsg);
  g.updatedAt = sysMsg.createdAt;
  persistChatGroup(g);
  persistChatMessage('GROUP', g.id, sysMsg);
  broadcastGroupUpdate(g);
  if (ioRef) {
    for (const m of g.members.values()) {
      if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', sysMsg);
    }
  }
  return { ok: true };
}

export function getGroupMessages(userId, groupId) {
  const g = chatGroups.get(groupId);
  if (!g || !g.members.has(userId)) return [];
  return g.messages.slice(-MAX_THREAD_MESSAGES);
}

export function sendGroupMessage(sender, { groupId, text = '', invite = null, replyTo = null } = {}) {
  const g = chatGroups.get(groupId);
  if (!g || !g.members.has(sender?.id)) return { ok: false, error: 'Bạn không thuộc nhóm này.' };
  const cleanText = String(text || '').trim().slice(0, 280);
  if (!cleanText) return { ok: false, error: 'Tin nhắn trống.' };

  const msg = {
    id: `gm_${crypto.randomUUID().slice(0, 10)}`,
    groupId: g.id,
    userId: sender.id,
    displayName: sender.displayName || sender.username || 'Lãnh Chúa',
    rankIcon: '⚔️',
    lang: detectQuickLang(cleanText),
    text: cleanText,
    invite: sanitizeInvite(invite),
    replyTo: sanitizeReplyTo(replyTo),
    createdAt: new Date().toISOString(),
  };

  g.messages.push(msg);
  if (g.messages.length > MAX_THREAD_MESSAGES) {
    g.messages.splice(0, g.messages.length - MAX_THREAD_MESSAGES);
  }
  g.updatedAt = msg.createdAt;
  persistChatGroup(g);
  persistChatMessage('GROUP', g.id, msg);

  if (ioRef) {
    for (const m of g.members.values()) {
      if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', msg);
    }
  }

  const botsInGroup = Array.from(g.members.values())
    .map((m) => getBotPersonaById(m.id))
    .filter(Boolean);
  if (botsInGroup.length && Math.random() < 0.78) {
    const bot = pickRandom(botsInGroup);
    const delay = 1700 + Math.floor(Math.random() * 2100);
    setTimeout(async () => {
      if (!chatGroups.has(g.id) || !g.members.has(bot.id)) return;
      const generated = await generateHumanReply({
        persona: bot,
        threadKey: `grp:${g.id}:${bot.id}`,
        userText: cleanText,
        historyMessages: g.messages.slice(-8),
        userId: sender.id,
        userDisplayName: sender.displayName || sender.username,
      });
      const reply = {
        id: `gm_${crypto.randomUUID().slice(0, 10)}`,
        groupId: g.id,
        userId: bot.id,
        displayName: bot.name,
        rankIcon: bot.rankIcon,
        lang: bot.lang,
        text: generated.text,
        invite: generated.invite,
        createdAt: new Date().toISOString(),
      };
      g.messages.push(reply);
      if (g.messages.length > MAX_THREAD_MESSAGES) {
        g.messages.splice(0, g.messages.length - MAX_THREAD_MESSAGES);
      }
      g.updatedAt = reply.createdAt;
      persistChatGroup(g);
      persistChatMessage('GROUP', g.id, reply);
      if (ioRef) {
        for (const m of g.members.values()) {
          if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', reply);
        }
      }
    }, delay);
  }

  return { ok: true, message: msg };
}

// ============================================================================
// 7. THẢ CẢM XÚC (REACTIONS) & THU HỒI TIN NHẮN TRONG 2 PHÚT (RECALL)
// ============================================================================
function findMessageContainer(userId, { scope = 'WORLD', messageId, peerId, groupId } = {}) {
  const cleanScope = String(scope || 'WORLD').toUpperCase();
  if (cleanScope === 'WORLD') {
    const msg = worldMessages.find((m) => m.id === messageId);
    return msg ? { scope: 'WORLD', msg, group: null, thread: null } : null;
  }
  if (cleanScope === 'DM' && peerId) {
    const thread = dmThreads.get(getDmKey(userId, peerId));
    if (!thread) return null;
    const msg = thread.messages.find((m) => m.id === messageId);
    return msg ? { scope: 'DM', msg, group: null, thread } : null;
  }
  if (cleanScope === 'GROUP' && groupId) {
    const group = chatGroups.get(groupId);
    if (!group || !group.members.has(userId)) return null;
    const msg = group.messages.find((m) => m.id === messageId);
    return msg ? { scope: 'GROUP', msg, group, thread: null } : null;
  }
  return null;
}

function broadcastToScope(found, eventName, payload) {
  if (!ioRef) return;
  if (found.scope === 'WORLD') {
    ioRef.emit(eventName, payload);
  } else if (found.scope === 'DM' && found.thread) {
    for (const [uid, info] of found.thread.participants.entries()) {
      if (!info.isBot) ioRef.to(`user:${uid}`).emit(eventName, payload);
    }
  } else if (found.scope === 'GROUP' && found.group) {
    for (const m of found.group.members.values()) {
      if (!m.isBot) ioRef.to(`user:${m.id}`).emit(eventName, payload);
    }
  }
}

export function toggleMessageReaction(user, { scope = 'WORLD', messageId, emoji, peerId, groupId } = {}) {
  if (!user?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  if (!ALLOWED_REACTIONS.has(emoji)) return { ok: false, error: 'Biểu cảm không hợp lệ.' };
  const found = findMessageContainer(user.id, { scope, messageId, peerId, groupId });
  if (!found || found.msg.recalled || found.msg.userId === 'system') {
    return { ok: false, error: 'Không thể thả cảm xúc tin nhắn này.' };
  }
  if (!found.msg.reactions || typeof found.msg.reactions !== 'object') {
    found.msg.reactions = {};
  }
  const current = Array.isArray(found.msg.reactions[emoji]) ? [...found.msg.reactions[emoji]] : [];
  const idx = current.indexOf(user.id);
  if (idx >= 0) current.splice(idx, 1);
  else current.push(user.id);

  if (current.length) found.msg.reactions[emoji] = current;
  else delete found.msg.reactions[emoji];

  const payload = {
    scope: found.scope,
    messageId: found.msg.id,
    peerId: peerId || null,
    groupId: groupId || null,
    reactions: { ...found.msg.reactions },
  };
  broadcastToScope(found, 'chat:msg:reacted', payload);
  if (found.scope === 'DM' || found.scope === 'GROUP') persistChatMessageState(found.msg);
  return { ok: true, ...payload };
}

export function recallMessage(user, { scope = 'WORLD', messageId, peerId, groupId } = {}) {
  if (!user?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const found = findMessageContainer(user.id, { scope, messageId, peerId, groupId });
  if (!found) return { ok: false, error: 'Không tìm thấy tin nhắn.' };
  const ownerId = found.msg.userId || found.msg.fromUserId;
  if (ownerId !== user.id) return { ok: false, error: 'Bạn chỉ có thể thu hồi tin nhắn của mình.' };
  if (found.msg.recalled) return { ok: true, alreadyRecalled: true };

  const ageMs = Date.now() - new Date(found.msg.createdAt).getTime();
  if (ageMs > RECALL_WINDOW_MS) {
    return { ok: false, error: 'Đã quá thời hạn 2 phút để thu hồi tin nhắn này.' };
  }

  found.msg.recalled = true;
  found.msg.text = '';
  found.msg.invite = null;
  found.msg.replyTo = null;
  found.msg.reactions = {};

  const payload = {
    scope: found.scope,
    messageId: found.msg.id,
    peerId: peerId || null,
    groupId: groupId || null,
  };
  broadcastToScope(found, 'chat:msg:recalled', payload);
  if (found.scope === 'DM' || found.scope === 'GROUP') persistChatMessageState(found.msg);
  return { ok: true, ...payload };
}

// ============================================================================
// 8. ĐỒNG BỘ 34 TÀI KHOẢN AI TOÀN CẦU VÀO BẢNG XẾP HẠNG MÙA 1 (SỐNG ĐỘNG THEO THỜI GIAN)
// ============================================================================
// Mùa 1 mới khởi tranh: phân bổ thực tế từ Sắt (0) -> Đồng (1) -> Vàng (2) (tối đa Vàng 4★),
// rank, sao, điểm và 4 hạng mục BXH đều lên/xuống tự nhiên theo chu kỳ thời gian như người chơi thật.
const SEASON1_TIERS = Object.freeze([
  { code: 'SAT', index: 0 },
  { code: 'DONG', index: 1 },
  { code: 'VANG', index: 2 },
]);
const AI_SIM_CYCLE_MS = 18 * 60 * 1000; // Mỗi ~18 phút mô phỏng 1 nhịp đấu mới (lên/xuống sao, tăng trận)
const AI_AVATAR_ROTATE_MS = 72 * 3600 * 1000; // Đổi tướng yêu thích nhẹ mỗi ~3 ngày cho tự nhiên
const SEASON1_EPOCH_MS = Date.UTC(2026, 11, 25, 0, 0, 0); // Mốc mở Mùa 1

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Chọn ảnh đại diện cho từng tài khoản AI từ HERO_AVATAR_CATALOG (tự động cập nhật khi có tướng mới):
 * ~76% dùng ảnh tướng yêu thích trong game, ~24% giữ chữ cái viết tắt giống người chơi thật chưa đặt ảnh.
 */
export function getBotAvatarUrl(personaId, nowMs = Date.now()) {
  if (!HERO_AVATAR_CATALOG.length) return null;
  const baseH = deterministicHash(`avt:${personaId}`);
  if ((baseH % 100) < 24) return null; // ~24% giữ avatar chữ cái mặc định
  const rotateBucket = Math.floor(nowMs / AI_AVATAR_ROTATE_MS);
  // Chỉ 1 số AI thi thoảng đổi ảnh tướng yêu thích theo chu kỳ dài
  const shift = (baseH % 4 === 0) ? (rotateBucket % 3) : 0;
  const pickIdx = (baseH + shift) % HERO_AVATAR_CATALOG.length;
  return HERO_AVATAR_CATALOG[pickIdx]?.portrait || null;
}

export function getGlobalChatLeaderboardEntries(nowMs = Date.now()) {
  const cycle = Math.floor(nowMs / AI_SIM_CYCLE_MS);
  // Tiến độ nhẹ theo số ngày kể từ mốc mở Mùa 1 (giới hạn 0..14 ngày để không phình quá đà)
  const daysElapsed = Math.max(0, Math.min(14, Math.floor((nowMs - SEASON1_EPOCH_MS) / (24 * 3600 * 1000))));

  return BOT_PERSONAS.map((p, idx) => {
    const h = deterministicHash(`s1:${p.id}`);
    // Nền khởi điểm Mùa 1: 6 Vàng, 14 Đồng, 14 Sắt (quy đổi ra tổng số sao: 0..14; Sắt=0..4, Đồng=5..9, Vàng=10..14)
    const baseTotalStars = idx < 6
      ? 10 + (h % 3) // Vàng 0..2★
      : idx < 20
        ? 5 + (h % 5) // Đồng 0..4★
        : (h % 5); // Sắt 0..4★

    // Mô phỏng dao động LÊN / XUỐNG rank theo thời gian (cửa sổ 6 nhịp gần nhất)
    let waveDelta = 0;
    let lastStepDelta = 0;
    for (let k = 5; k >= 0; k -= 1) {
      const stepHash = deterministicHash(`step:${p.id}:${cycle - k}`);
      // ~38% thắng (+1 sao), ~32% thua (-1 sao), ~30% nghỉ/giữ nguyên (0)
      const roll = stepHash % 100;
      const d = roll < 38 ? 1 : roll < 70 ? -1 : 0;
      waveDelta += d;
      if (k === 0) lastStepDelta = d;
    }

    // Tổng sao hiện tại dao động mượt quanh nền (tối thiểu 0 = Sắt 0★, tối đa 14 = Vàng 4★ trong đầu Mùa 1)
    const clampedDelta = Math.max(-3, Math.min(3, waveDelta));
    const currentTotalStars = Math.max(0, Math.min(14, baseTotalStars + clampedDelta));
    const peakTotalStars = Math.max(currentTotalStars, Math.min(14, baseTotalStars + Math.max(0, clampedDelta) + (h % 2)));

    const tierIndex = Math.min(2, Math.floor(currentTotalStars / 5));
    const stars = currentTotalStars % 5;
    const peakTierIndex = Math.min(2, Math.floor(peakTotalStars / 5));
    const tier = SEASON1_TIERS[tierIndex];
    const peakTier = SEASON1_TIERS[peakTierIndex];

    const pointHash = deterministicHash(`pts:${p.id}:${cycle}`);
    const points = 60 + (pointHash % 860);

    // Phân bổ sở trường độc lập với bậc Rank để MỌI tài khoản (kể cả Sắt/Đồng) đều có thể tỏa sáng ở 3 bảng còn lại!
    // 0: Chiến Thần Diệt Địch, 1: Thần Tốc Công Thành, 2: Chiến Thuật Gia, 3: Toàn Diện
    const specialty = deterministicHash(`spec:${p.id}`) % 4;

    // Thống kê quy đổi đúng tỉ lệ trận đấu thực tế trong game (mỗi trận 8k–55k lính, 500–4k pháo)
    const extraMatches = Math.min(12, Math.floor(daysElapsed * 0.7) + (cycle % 5));
    const baseMatches = tierIndex === 2 ? 7 + (h % 5) : tierIndex === 1 ? 5 + (h % 5) : 3 + (h % 5);
    const totalMatches = baseMatches + extraMatches;

    const killerBoost = specialty === 0 ? 1.85 : specialty === 3 ? 1.25 : 0.92;
    const avgKillsPerMatch = Math.round((7800 + (h % 13500)) * killerBoost);
    const killDrift = (pointHash % 4200);
    const totalKills = totalMatches * avgKillsPerMatch + killDrift;
    const maxKillsInMatch = Math.round(avgKillsPerMatch * (1.32 + ((h % 45) / 100)) + (pointHash % 2800));
    const totalSiegeKilled = Math.max(120, Math.round(totalKills * (0.052 + ((h % 24) / 1000))));

    // Hạng mục Thần Tốc Công Thành (thay đổi nhẹ khi AI vừa thắng trận tốc chiến)
    const speedSpecialtyBonus = specialty === 1 ? 1.15 : specialty === 3 ? 0.45 : 0;
    const speedWave = lastStepDelta > 0 ? 0.14 : 0;
    const citiesPerMin = Number((0.95 + speedSpecialtyBonus + ((h % 135) / 100) + speedWave).toFixed(2));
    const bestDurationSec = Math.max(135, Math.round((340 - (specialty === 1 ? 85 : 0)) + (h % 130) - (lastStepDelta > 0 ? 14 : 0)));
    const maxCities = 6 + (specialty === 1 ? 7 : 0) + tierIndex * 2 + (h % 9);

    // Hạng mục Chiến Thuật Gia Tài Ba (tất cả 34 AI đều có thành tích S/SS riêng, nhóm sở trường Chiến Thuật dẫn đầu)
    const stratBonus = specialty === 2 ? 3 : specialty === 3 ? 1 : 0;
    const sssCount = specialty === 2 && ((h + (cycle % 3)) % 4 === 0) ? 1 : 0;
    const ssCount = (specialty === 2 ? 1 + (h % 3) : (tierIndex === 2 && (h % 2 === 0) ? 1 : (h % 4 === 0 ? 1 : 0)));
    const sCount = 1 + stratBonus + ((h + Math.max(0, lastStepDelta)) % 4);
    const highGradeCount = sssCount + ssCount + sCount;
    const avgScore = Math.min(93, 66 + (specialty === 2 ? 11 : 0) + tierIndex * 4 + ((h + (pointHash % 6)) % 9));

    const pres = getBotPresence(p.id);
    return {
      user_id: p.id,
      username: p.id.replace(/^u_/, ''),
      display_name: p.name,
      avatar_url: getBotAvatarUrl(p.id, nowMs),
      is_bot: 0, // Ẩn tag BOT để đồng bộ như người chơi thật trên server
      is_online: pres.isOnline ? 1 : 0,
      last_seen: pres.lastSeen,
      rank_tier: tier.code,
      rank_tier_index: tier.index,
      rank_stars: stars,
      rank_points: points,
      peak_rank: peakTier.code,
      rank_trend: lastStepDelta, // +1 vừa lên sao, -1 vừa tụt sao, 0 giữ nguyên
      total_kills: totalKills,
      max_kills_in_match: maxKillsInMatch,
      total_siege_killed: totalSiegeKilled,
      total_matches: totalMatches,
      cities_per_min: citiesPerMin,
      best_duration_sec: bestDurationSec,
      max_cities: maxCities,
      high_grade_count: highGradeCount,
      sss_count: sssCount,
      ss_count: ssCount,
      s_count: sCount,
      avg_score: avgScore,
    };
  });
}
