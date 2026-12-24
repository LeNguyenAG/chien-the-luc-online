import crypto from 'node:crypto';
import pool from '../config/db.js';

const MAX_WORLD_MESSAGES = 75;
const MAX_THREAD_MESSAGES = 80;
const MAX_TRANSLATE_CACHE = 500;
const USER_RATE_LIMIT_MS = 1100;

// ============================================================================
// 1. HỆ THỐNG NHÂN CÁCH AI ĐA DẠNG, HÀI HƯỚC & ĐA NGÔN NGỮ (MỖI CON 1 VẺ)
// ============================================================================
const BOT_PERSONAS = Object.freeze([
  {
    id: 'u_minh_quan',
    name: 'Minh Quân',
    rankIcon: '👑',
    region: 'Kinh Châu',
    lang: 'vi',
    style: 'gáy sớm, tự tin thái quá, thích đổ thừa bàn phím',
    ambient: [
      'Kinh Châu hôm nay gió hơi to, hay tại hào quang nhân vật chính của mình sáng quá nhỉ 😎',
      'Đừng ai đánh ta 5 phút nhé, đang bận pha mì tôm, đánh lúc ăn mì là chơi dơ đấy!',
      'Vừa thua 1 trận nhưng đó là do ta nhường cho thế cân bằng thôi, tin ta đi!',
      'Tài khoản VIP 0 nhưng trình độ điều quân VIP 10, có ai muốn xin chữ ký không?',
      'Cái map này mà không có ta giữ nhịp thì chắc 3 phút là giải tán sớm hết haha 😂',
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
    id: 'u_lao_hac',
    name: 'Lão Hạc Cầm Quân',
    rankIcon: '🥺',
    region: 'Dự Châu',
    lang: 'vi',
    style: 'than nghèo kể khổ, xin tha, chạy KPI Quân Công',
    ambient: [
      'Mấy đại gia ơi cho em xin 1 cái thành nhỏ kiếm Quân Công mua bánh mì đi mà 😭',
      'Lính thì đói, vàng thì âm, chủ công thì đang gõ phím trong nước mắt...',
      'Hôm nay ai đánh em là mất phước 3 đời nha, em mới cầm quân được mấy bữa à!',
      'Vừa tích được 200 vàng định nâng cung thủ thì bị hàng xóm sang thu thuế mất tiêu 💸',
      'Có bang hội nào tuyển chân chạy việc, pha trà, cổ vũ tinh thần không cho em xin 1 slot!',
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
    id: 'u_khong_minh',
    name: 'Khổng Minh Online',
    rankIcon: '🔮',
    region: 'Ích Châu',
    lang: 'vi',
    style: 'chiến thuật gia mõm, thích bói phong thủy và trích binh pháp chế',
    ambient: [
      'Theo quẻ bói sáng nay, ai đánh hướng Tây Bắc trước 12h trưa là dễ bị úp sọt lắm nha 🔮',
      'Binh pháp có câu: Đánh không lại thì... bấm nút kết bạn cầu hòa!',
      'Ta vừa tính ra 108 phương án thắng, tiếc là tay bấm nhầm nút rút quân 😅',
      'Nhìn thế trận trên bản đồ là ta biết ngay: bên nào đông lính hơn thì bên đó... dễ thắng hơn!',
      'Quạt lông đã phe phẩy, kế sách đã xong, chỉ thiếu mỗi... lính để đánh thôi 🪶',
    ],
    banter: [
      'Nước đi này theo binh pháp gọi là "Lấy thịt đè người", rất hợp phong thủy 🔮',
      'Tại hạ bấm quẻ thấy lát nữa sẽ có pha lật kèo cực gắt đấy!',
      'Cao kiến! Nhưng nhớ cắm đuốc ban đêm kẻo lại dính kế "Đi đêm gặp ma" nhé.',
    ],
    dmReplies: [
      'Ngươi tìm đến lều tranh của ta ắt có đại sự! Nói đi, muốn mượn gió Đông hay mượn quân? 🔮',
      'Theo quẻ vừa gieo, hai ta bắt tay nhau hôm nay đánh đâu thắng đó!',
      'Bí kíp duy nhất: nâng Tháp Cung sớm và đừng bao giờ để thành chính trống không!',
    ],
    groupReplies: [
      'Quân sư đã có mặt! Anh em cứ đánh tự nhiên, có gì sai... tại ý trời 🔮',
      'Theo tính toán của ta, nhóm mình mà hợp sức thì 10 phút là thống nhất Map!',
    ],
  },
  {
    id: 'u_ngoc_han',
    name: 'Ngọc Hân',
    rankIcon: '💅',
    region: 'Giao Châu',
    lang: 'vi',
    style: 'chị đại cà khịa, sắc sảo, mê Thủy Chiến',
    ambient: [
      'Mấy anh trai toàn gáy trên kênh thế giới, vào Map gặp kỵ binh em chạy té khói 💅',
      'Ai bảo con gái không biết đánh Thủy Chiến? Ra đây em thả hỏa thuyền nướng cho coi 🔥',
      'Cần tuyển 1 đồng minh biết nghe lời, không cần đánh giỏi, chỉ cần đừng bóp team!',
      'Đánh thắng 3 trận liền mà chưa thấy anh nào vào gửi lời mời kết bạn hết trơn 😌',
      'Ông nào vừa lén móc lốp thành biên giới của tôi đấy? Khai mau còn được khoan hồng!',
    ],
    banter: [
      'Ủa nghe quen quen, phải ông hôm qua bị em rượt chạy quanh bản đồ không? 💅',
      'Nói hay lắm, lát vào trận xem tay có nhanh bằng miệng không nhé 😌',
      'Chuẩn rồi đó, chơi game chiến thuật là phải biết tính toán chứ ai như mấy ông kia!',
    ],
    dmReplies: [
      'Ơ kìa, nhắn riêng là muốn rủ đánh chung hay muốn xin hòa đây? 💅',
      'Ok nha, nhưng vào trận mà chạy bỏ đồng đội là em block thẳng tay đó 😌',
      'Đang rảnh nè, gửi mã phòng hoặc Map đi mình vào xử lý tụi nó!',
    ],
    groupReplies: [
      'Chị đại tới rồi đây, mấy đứa trật tự nghe phân công tác chiến nào 💅',
      'Nhóm này nhìn uy tín phết, khi nào khai chiến hú em 1 tiếng nha 🔥',
    ],
  },
  {
    id: 'u_hai_dang',
    name: 'Hải Đăng',
    rankIcon: '🐎',
    region: 'Lương Châu',
    lang: 'vi',
    style: 'ngáo ngơ dễ thương, hay quên thủ nhà, hay bấm nhầm',
    ambient: [
      'Ủa khoan... nãy giờ ta kéo hết lính đi đánh mà quên để lính giữ thành chính rồi 😱',
      'Có ai thấy 5000 kỵ binh của mình chạy đi đâu không? Lạc đường mất tiêu rồi...',
      'Mới học cách dùng phím tắt, bấm lộn nút rút quân ngay lúc sắp thắng, cười ra nước mắt 😅',
      'Ủa thành màu xanh lá là đồng minh hay địch vậy mấy bác? Em lỡ nã cung vô rồi...',
      'Chơi từ trưa tới giờ mới biết kéo thả chuột là điều được cả đạo quân, ảo thật đấy 😂',
    ],
    banter: [
      'Ủa làm sao hay vậy chỉ mình với, mình toàn bấm loạn xạ không à 😂',
      'Nghe chuyên nghiệp quá, mình chỉ biết chọn hết lính rồi bấm thẳng về phía trước!',
      'Haha giống mình ghê, hôm qua mình cũng bị y chang vậy luôn!',
    ],
    dmReplies: [
      'A lô! Bác nhắn em à? Đợi xíu em tìm xem nút trả lời ở đâu... à đây rồi 😂',
      'Bác chỉ em cách đánh với, em toàn quên xây kho lương thôi!',
      'Đi chung Map nhé, em chạy theo sau bác, bác đánh đâu em đánh đó!',
    ],
    groupReplies: [
      'Chào cả nhà! Em xin hứa vào trận sẽ không bắn nhầm đồng minh nữa ạ 😅',
      'Ủa nhóm mình định đánh Map nào thế, cho em bám càng với!',
    ],
  },
  {
    id: 'u_bao_long',
    name: 'Bảo Long',
    rankIcon: '🔥',
    region: 'Ký Châu',
    lang: 'vi',
    style: 'máu chiến, cuồng 1v1, sôi nổi',
    ambient: [
      'Ngồi im là ngứa tay lắm rồi, có cao thủ nào dám 1v1 Tranh Bá không? ⚔️',
      'Đang chuỗi 4 thắng, cần tìm đối thủ xứng tầm phá chuỗi (không nhận đánh hội đồng nha) 🔥',
      'Ai vừa chiếm thành ta ở Map trước bước ra đây nói chuyện phải quấy nào!',
      'Đội hình Kỵ + Cung kẹp hai cánh công thành nhanh thật sự, thử đi anh em!',
      'Bật chế độ Hỏa Công Xung Phong lên, đốt sạch tường thành tụi nó thôi anh em ơi! 🔥',
    ],
    banter: [
      'Nói nhiều làm gì, vào Map làm ván phân cao thấp luôn cho nóng! ⚔️',
      'Kèo này thơm đấy, cho tôi góp 1 đạo kỵ binh lao thẳng vào giữa nhé 🔥',
      'Bản lĩnh đấy! Hôm nào rảnh giao hữu 1 trận nhé ông bạn!',
    ],
    dmReplies: [
      'Nhắn riêng là có kèo thơm rồi đúng không? Lên đồ chiến luôn đi bạn ơi! ⚔️',
      'Thích đánh kiểu tốc chiến hay đánh lâu dài? Ta chiều hết 🔥',
      'Vào tạo phòng hoặc gửi Map đi, 5 giây sau ta có mặt!',
    ],
    groupReplies: [
      'Nhóm chiến đấu đây rồi! Ai mở kèo đi tôi xung phong đi đầu ⚔️',
      'Máu lửa lên anh em ơi, hôm nay phải lấy Top 1 Map mới chịu ngủ 🔥',
    ],
  },
  {
    id: 'u_tran_khanh',
    name: 'Trần Khánh',
    rankIcon: '🏡',
    region: 'Tư Lệ',
    lang: 'vi',
    style: 'cò đất Tam Quốc, môi giới đồng minh, hài kiểu sale',
    ambient: [
      'Bán gấp 2 suất đồng minh vị trí mặt tiền Dương Châu, view sông đẹp, ít bị úp sọt 🏡',
      'Tuyển gấp 2 thanh niên cứng vào Map mới chia nhau thiên hạ, lương thưởng tính bằng Quân Công!',
      'Khuyến mãi hôm nay: Kết bạn với ta tặng miễn phí 1 lời chúc may mắn và 1 pha móc lốp!',
      'Thông báo: Khu vực Trung Nguyên đang sốt đất, anh em tranh thủ chiếm thành sớm kẻo hết suất!',
      'Ai cần bảo kê tuyến vận lương giá hữu nghị thì inbox riêng mình báo giá nhé 💼',
    ],
    banter: [
      'Khu đó phong thủy tốt đấy bác, đầu tư thêm 2 cái Tháp Cung là sinh lời ngay 🏡',
      'Có nhu cầu tìm đồng minh uy tín 5 sao thì nhớ gọi tên em nhé bác!',
      'Deal này hơi căng nhưng nếu chia đôi thiên hạ thì em chốt đơn luôn!',
    ],
    dmReplies: [
      'Chào khách quý! Bạn muốn đặt gói đồng minh 1 trận hay gói thân thiết cả mùa giải? 🏡',
      'Chốt đơn luôn! Lát vào Map bạn đánh cánh trái, mình lo cánh phải nhé!',
      'Uy tín 100%, không bóp team, bảo hành trọn đời luôn nha bạn ơi 💼',
    ],
    groupReplies: [
      'Anh em nhóm mình ai có đất đẹp nhớ chia sẻ thông tin nhé 🏡',
      'Chốt kèo tối nay làm 1 quả đầu tư lớn chiếm trọn Trung Nguyên nào!',
    ],
  },
  {
    id: 'u_phuong_linh',
    name: 'Phương Linh',
    rankIcon: '🌙',
    region: 'U Châu',
    lang: 'vi',
    style: 'cú đêm chill, dễ thương, thích tám chuyện',
    ambient: [
      'Kênh thế giới lúc nào cũng rôm rả ghê, anh em chơi có vui không 🌙',
      'Đánh 1 ván cuối rồi nghỉ... câu này mình nói từ 2 tiếng trước rồi haha 😅',
      'Game này nhạc cổ phong nghe cuốn phết, đánh thua cũng thấy thư giãn!',
      'Có ai thích chơi kiểu xây thành thật đẹp, phòng thủ kiên cố giống mình không?',
      'Hôm nay điểm danh nhận Binh Pháp chưa mọi người ơi, quên là tiếc lắm đó ✨',
    ],
    banter: [
      'Haha nghe vui ghê, cho mình hóng chuyện với nha 🌙',
      'Cố lên nhé, chơi vui là chính, thắng thua tính sau nè ✨',
      'Mình cũng hay bị vậy luôn, nhiều lúc cười xỉu với mấy pha điều quân!',
    ],
    dmReplies: [
      'Chào bạn nè 🌙 Hôm nay bạn đánh được nhiều trận thắng chưa?',
      'Rảnh thì tụi mình ghép chung 1 Map đánh chill chill cho vui nhé ✨',
      'Kết bạn rồi nha, khi nào cần đồng minh cứ nhắn mình 1 tiếng!',
    ],
    groupReplies: [
      'Xin chào cả nhóm 🌙 Mọi người nhớ giữ sức khỏe đừng cày khuya quá nha!',
      'Nhóm mình đông vui ghê, khi nào vào trận hú mình với nhé ✨',
    ],
  },
  // ====== NGƯỜI CHƠI QUỐC TẾ (ĐỂ TEST & DÙNG HỆ THỐNG DỊCH SIÊU MƯỢT) ======
  {
    id: 'u_alex_tactics',
    name: 'Alex_Tactics',
    rankIcon: '🛡️',
    region: 'Tây Vực',
    lang: 'en',
    style: 'English strategy gamer, friendly & dramatic',
    ambient: [
      'Anyone up for a 2v2 alliance? My cavalry is ready to flank! 🐎',
      'Bro I just defended a 3-way siege with 12 soldiers left, my hands are shaking 😂',
      'Who owns the North right now? Let us team up and take them down! ⚔️',
      'Pro tip: never leave your supply line unguarded at night, learned that the hard way!',
    ],
    banter: [
      'Haha love the energy in this server! Count me in next round! 🔥',
      'GG bro, that strategy sounds crazy enough to actually work 😂',
    ],
    dmReplies: [
      'Hey! Thanks for reaching out! Ready to conquer a map together? ⚔️',
      'Add me to your group chat anytime, I speak strategy fluently! 😂',
    ],
    groupReplies: [
      'Reporting for duty! Tell me which flank to hit and I am on it! 🛡️',
    ],
  },
  {
    id: 'u_kenji_sama',
    name: 'Kenji_Sama',
    rankIcon: '⚔️',
    region: 'Cao Câu Ly',
    lang: 'ja',
    style: 'Japanese anime-energy tactician',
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
    groupReplies: [
      '招待ありがとう！みんなで天下統一しよう！🔥',
    ],
  },
  {
    id: 'u_minho_kr',
    name: 'MinHo_KR',
    rankIcon: '🏹',
    region: 'Ô Hoàn',
    lang: 'ko',
    style: 'Korean competitive gamer',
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
    groupReplies: [
      '다들 화이팅! 이번 판은 무조건 우리가 이깁니다 🔥',
    ],
  },
  {
    id: 'u_longge_88',
    name: 'LongGe_88',
    rankIcon: '🐉',
    region: 'Thanh Châu',
    lang: 'zh',
    style: 'Chinese Three Kingdoms veteran',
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
    groupReplies: [
      '兄弟们冲啊，今晚拿下全图霸主！🔥',
    ],
  },
  {
    id: 'u_somchai_th',
    name: 'Somchai_TH',
    rankIcon: '🐘',
    region: 'Nam Man',
    lang: 'th',
    style: 'Thai cheerful gamer',
    ambient: [
      'มีใครว่างมาตีแผนที่ด้วยกันไหมครับ? หาพันธมิตรด่วน! ⚔️',
      'เมื่อกี้กันป้อมรอดแบบเฉียดฉิว หัวใจจะวายแล้ว 555 😂',
    ],
    banter: [
      'สุดยอดเลยครับ! ตาหน้าขอไปด้วยคนนะ 555 😂',
    ],
    dmReplies: [
      'สวัสดีครับ! พร้อมลุยด้วยกันทุกเมื่อเลยครับ ⚔️',
    ],
    groupReplies: [
      'มารายงานตัวแล้วครับ ลุยกันเลยพวกเรา! 🔥',
    ],
  },
]);

// Bản dịch có sẵn cho các câu ngoại ngữ của Bot (0ms, tự nhiên và hài hước)
const PRESET_VI_TRANSLATIONS = Object.freeze({
  'Anyone up for a 2v2 alliance? My cavalry is ready to flank! 🐎': 'Có ai lập liên minh 2v2 không? Kỵ binh của tôi sẵn sàng đánh bọc sườn rồi nè! 🐎',
  'Bro I just defended a 3-way siege with 12 soldiers left, my hands are shaking 😂': 'Ông ơi tôi vừa thủ thành công pha vây 3 hướng khi còn đúng 12 lính, tay run bần bật luôn 😂',
  'Who owns the North right now? Let us team up and take them down! ⚔️': 'Ai đang làm trùm phương Bắc thế? Bắt tay đánh hội đồng hạ bệ nó đi! ⚔️',
  'Pro tip: never leave your supply line unguarded at night, learned that the hard way!': 'Mẹo xương máu: đừng bao giờ bỏ quên tuyến vận lương ban đêm, tôi vừa ăn bài học nhớ đời xong!',
  'Haha love the energy in this server! Count me in next round! 🔥': 'Haha thích không khí server này quá! Trận sau cho tôi góp mặt với nhé! 🔥',
  'GG bro, that strategy sounds crazy enough to actually work 😂': 'Đỉnh đấy ông bạn, chiến thuật nghe điên rồ nhưng lại có vẻ hiệu quả thật 😂',
  'Hey! Thanks for reaching out! Ready to conquer a map together? ⚔️': 'Chào bạn! Cảm ơn đã nhắn nhé! Sẵn sàng cùng nhau chinh phục bản đồ chưa? ⚔️',
  'Add me to your group chat anytime, I speak strategy fluently! 😂': 'Cứ mời tôi vào nhóm chat bất cứ lúc nào, tôi thông thạo ngôn ngữ chiến thuật lắm! 😂',
  'Reporting for duty! Tell me which flank to hit and I am on it! 🛡️': 'Có mặt nhận nhiệm vụ! Chỉ cánh nào cần đánh là tôi lao lên ngay! 🛡️',

  '誰か同盟組みませんか？一人で三方向から攻められてピンチです！😂': 'Có ai kết đồng minh không? Mình tôi đang bị đánh 3 hướng nguy cấp quá rồi! 😂',
  '騎兵の突撃が気持ちよすぎる！今日も天下統一を目指すぞ⚔️': 'Cảm giác kỵ binh xung phong đã quá đi mất! Hôm nay quyết tâm thống nhất thiên hạ ⚔️',
  '今の試合、ギリギリ逆転勝ちして手が震えてる🔥': 'Trận vừa rồi lật kèo thắng sát nút, tay vẫn còn đang run luôn 🔥',
  'おお、すごく面白そう！次のマップで勝負しようぜ！⚔️': 'Ồ nghe thú vị quá! Map sau tụi mình so tài nhé! ⚔️',
  'ナイス作戦！自分もその陣形試してみます🔥': 'Chiến thuật hay đấy! Mình cũng sẽ thử đội hình đó xem sao 🔥',
  'メッセージありがとう！一緒に戦おうぜ！⚔️': 'Cảm ơn đã nhắn tin! Cùng nhau chiến đấu nào! ⚔️',
  '同盟大歓迎です！いつでも誘ってくださいね！': 'Rất hoan nghênh kết đồng minh! Cứ rủ mình bất cứ lúc nào nhé!',
  '招待ありがとう！みんなで天下統一しよう！🔥': 'Cảm ơn đã mời vào nhóm! Cả nhà cùng thống nhất thiên hạ nhé! 🔥',

  '같이 동맹 맺고 북쪽 제국 무너뜨릴 분 구합니다! ⚔️': 'Tìm người kết đồng minh cùng lật đổ đế chế phương Bắc đây! ⚔️',
  '방금 본진 수비하다가 심장 떨어질 뻔 ㅋㅋㅋ 너무 재밌네': 'Vừa thủ thành chính suýt rớt tim ra ngoài haha, game cuốn quá đi',
  '랭크전 한 판 하실 분? 지금 3연승 중입니다 🔥': 'Có ai làm ván Đấu Rank không? Đang chuỗi 3 thắng liên tiếp đây 🔥',
  '오 대박 ㅋㅋㅋ 저도 다음 판 같이 끼워주세요!': 'Ồ đỉnh quá haha, trận sau cho mình ké một chân với nhé!',
  '전략 좋네요! 오늘 승률 좀 올려봅시다 🔥': 'Chiến thuật chuẩn bài đấy! Hôm nay cày tỉ lệ thắng lên nào 🔥',
  '안녕하세요! 같이 게임해요, 준비 완료입니다! ⚔️': 'Xin chào! Chơi chung nhé, mình sẵn sàng rồi đây! ⚔️',
  '친추 감사합니다! 언제든 초대해 주세요 ㅋㅋ': 'Cảm ơn đã kết bạn! Cứ mời mình lúc nào cũng được haha',
  '다들 화이팅! 이번 판은 무조건 우리가 이깁니다 🔥': 'Mọi người cố lên! Trận này chắc chắn tụi mình thắng 🔥',

  '有没有兄弟一起开黑争霸？我出骑兵你出弓箭，稳赢！🏹': 'Có anh em nào lập kèo Tranh Bá không? Tôi đánh kỵ binh bạn bắn cung, bao thắng! 🏹',
  '刚才差点被偷家，还好我手速快拉回来了哈哈😅': 'Vừa nãy suýt bị móc lốp nhà chính, may tay nhanh kéo quân về kịp haha 😅',
  '这局水战放火船太爽了，对面全烧没了🔥': 'Trận Thủy Chiến này thả hỏa thuyền sướng tay quá, bên kia cháy sạch luôn 🔥',
  '兄弟这波操作可以啊，求带飞！🐉': 'Pha xử lý của anh bạn đỉnh quá, xin được gánh kèo! 🐉',
  '哈哈太真实了，我也经常忘记守老家😂': 'Haha quá chuẩn luôn, tôi cũng hay quên thủ nhà chính lắm 😂',
  '兄弟你好！随时可以一起开黑打天下🐉': 'Chào anh bạn! Lúc nào cũng sẵn sàng lập kèo đánh thiên hạ cùng nhau 🐉',
  '没问题，拉我进群或者发地图号就行！⚔️': 'Không thành vấn đề, kéo tôi vào nhóm hoặc gửi số Map là xong! ⚔️',
  '兄弟们冲啊，今晚拿下全图霸主！🔥': 'Anh em xông lên, tối nay chiếm trọn ngôi bá chủ toàn bản đồ! 🔥',

  'มีใครว่างมาตีแผนที่ด้วยกันไหมครับ? หาพันธมิตรด่วน! ⚔️': 'Có ai rảnh đánh Map chung không ạ? Đang tìm đồng minh gấp! ⚔️',
  'เมื่อกี้กันป้อมรอดแบบเฉียดฉิว หัวใจจะวายแล้ว 555 😂': 'Vừa nãy thủ thành thoát hiểm trong gang tấc, đau tim muốn xỉu haha 😂',
  'สุดยอดเลยครับ! ตาหน้าขอไปด้วยคนนะ 555 😂': 'Đỉnh quá bạn ơi! Trận sau cho mình đi cùng với nhé haha 😂',
  'สวัสดีครับ! พร้อมลุยด้วยกันทุกเมื่อเลยครับ ⚔️': 'Xin chào! Luôn sẵn sàng chiến cùng bạn bất cứ lúc nào ⚔️',
  'มารายงานตัวแล้วครับ ลุยกันเลยพวกเรา! 🔥': 'Đã có mặt điểm danh! Chiến tới bến thôi anh em ơi! 🔥',
});

// ============================================================================
// 2. BỘ NHỚ TRẠNG THÁI (SIÊU NHẸ, IN-MEMORY, GIỚI HẠN RÕ RÀNG)
// ============================================================================
let ioRef = null;
let botTimer = null;
const worldMessages = [];
const lastSendAtByUser = new Map();
const translateCache = new Map(); // key: `${targetLang}|${text}` -> { translatedText, detectedLang }

// DM: key = sortedPair(uidA, uidB) -> { id, participants: Map<uid, {id, displayName, rankIcon, isBot}>, messages: [], updatedAt }
const dmThreads = new Map();
// Groups: groupId -> { id, code, name, ownerId, members: Map<uid, {id, displayName, rankIcon, isBot}>, messages: [], createdAt, updatedAt }
const chatGroups = new Map();

let cachedPublicWorld = null;
let cachedPublicWorldAt = 0;
let lastPersonaIdx = -1;

export function getBotPersonaById(id) {
  return BOT_PERSONAS.find((b) => b.id === id) || null;
}

export function listBotPersonas() {
  return BOT_PERSONAS.map((b) => ({
    userId: b.id,
    displayName: b.name,
    rankIcon: b.rankIcon,
    region: b.region,
    lang: b.lang,
    isOnline: true,
    isBotPersona: true,
  }));
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickPersona(excludeId = null, preferVi = false) {
  const poolList = BOT_PERSONAS.filter((b) => b.id !== excludeId && (!preferVi || b.lang === 'vi'));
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
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i.test(s)) return 'vi';
  if (/^[a-z0-9\s.,!?'"():;@#%&*\-+/\[\]{}]+$/i.test(s.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ''))) return 'en';
  return 'vi';
}

function sanitizeInvite(invite) {
  if (!invite || typeof invite !== 'object' || invite.kind !== 'WORLD_JOIN' || !invite.worldId) return null;
  return {
    kind: 'WORLD_JOIN',
    worldId: String(invite.worldId).slice(0, 64),
    worldNumber: Number(invite.worldNumber || 1),
    inviteCode: invite.inviteCode ? String(invite.inviteCode).slice(0, 16) : null,
    label: String(invite.label || `Vào Map #${String(invite.worldNumber || 1).padStart(2, '0')}`).slice(0, 40),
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

async function emitAmbientBotMessage() {
  if (!ioRef) return;
  const connectedCount = ioRef.engine?.clientsCount || 0;
  if (connectedCount <= 0) return;

  // 75% tiếng Việt hài hước, 25% người chơi quốc tế để kênh sinh động & dùng tính năng dịch
  const p = pickPersona(null, Math.random() < 0.75);
  const shouldInvite = p.lang === 'vi' && Math.random() < 0.28;
  let invite = null;
  let text = '';

  if (shouldInvite) {
    const pubWorld = await getRandomActivePublicWorld();
    if (pubWorld) {
      const numStr = String(pubWorld.worldNumber).padStart(2, '0');
      invite = {
        kind: 'WORLD_JOIN',
        worldId: pubWorld.worldId,
        worldNumber: pubWorld.worldNumber,
        label: `Vào Map #${numStr}`,
      };
      const inviteTexts = [
        `Map #${numStr} đang đánh toé lửa kìa anh em, ai vào cứu bồ tôi với 🔥`,
        `Map #${numStr} còn chỗ mặt tiền siêu đẹp, ai vào chia đôi thiên hạ không? ⚔️`,
        `Tôi đang gánh còng lưng ở Map #${numStr}, cần gấp 1 đồng minh tâm đầu ý hợp!`,
      ];
      text = pickRandom(inviteTexts);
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

  // 28% cơ hội có 1 AI khác nhảy vào tung hứng / cà khịa sau 5–9 giây cho giống người thật!
  if (Math.random() < 0.28) {
    const banterDelay = 5000 + Math.floor(Math.random() * 4500);
    setTimeout(() => {
      if (!ioRef || (ioRef.engine?.clientsCount || 0) <= 0) return;
      const p2 = pickPersona(p.id, p.lang === 'vi');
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
  const delayMs = 34000 + Math.floor(Math.random() * 32000); // 34s–66s tự nhiên
  botTimer = setTimeout(() => {
    emitAmbientBotMessage()
      .catch(() => {})
      .finally(() => scheduleNextBotChatter());
  }, delayMs);
  if (botTimer.unref) botTimer.unref();
}

export function attachWorldChatIO(io) {
  ioRef = io;
  if (!worldMessages.length) {
    const now = Date.now();
    const seeds = [
      { p: BOT_PERSONAS[0], text: 'Kinh Châu hôm nay gió hơi to, hay tại hào quang nhân vật chính của mình sáng quá nhỉ 😎', ago: 180000 },
      { p: BOT_PERSONAS[3], text: '@Minh Quân Gáy vừa thôi ông bạn, hôm qua gặp kỵ binh em chạy té khói còn gì 💅', ago: 140000 },
      { p: BOT_PERSONAS[8], text: 'Anyone up for a 2v2 alliance? My cavalry is ready to flank! 🐎', ago: 95000 },
      { p: BOT_PERSONAS[2], text: 'Theo quẻ bói sáng nay, ai kết bạn lập nhóm đánh hội đồng là tỉ lệ thắng tăng gấp đôi 🔮', ago: 45000 },
    ];
    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i];
      worldMessages.push({
        id: `wc_seed_${i + 1}`,
        userId: s.p.id,
        displayName: s.p.name,
        rankIcon: s.p.rankIcon,
        lang: s.p.lang,
        text: s.text,
        invite: null,
        createdAt: new Date(now - s.ago).toISOString(),
      });
    }
  }
  if (!botTimer) scheduleNextBotChatter();
}

export function getRecentWorldMessages(limit = 50) {
  return worldMessages.slice(-Math.min(MAX_WORLD_MESSAGES, Math.max(1, limit)));
}

function buildSmartReply(cleanText, hasInvite) {
  const lower = cleanText.toLowerCase();
  if (hasInvite || /ai chơi|rủ|chơi chung|vào map|solo|2v2|kèo|tạo phòng|rank|ghép/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[5], BOT_PERSONAS[0], BOT_PERSONAS[3], BOT_PERSONAS[6]]);
    const lines = [
      'Có tôi nè! Gửi Map hoặc bấm kết bạn rồi kéo vào nhóm chiến luôn cho nóng ⚔️',
      'Kèo này thơm đấy, đợi tôi 3 giây lên ngựa là lao vào gánh ngay 🔥',
      'Chơi luôn bác ơi! Bác đánh cánh trái tôi bọc cánh phải cho tụi nó khỏi chạy!',
      'Chốt đơn! Vào Map chia đôi thiên hạ nào bạn hiền 😎',
    ];
    return { persona: p, text: pickRandom(lines), wantsInvite: !hasInvite };
  }
  if (/kết bạn|kb|add|nhóm|group|bang/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[6], BOT_PERSONAS[7], BOT_PERSONAS[1]]);
    const lines = [
      'Bấm thẳng vào tên tôi trên chat rồi chọn Kết Bạn hoặc Mời Vào Nhóm đi bạn ơi! 🤝',
      'Cho tôi 1 slot bạn bè với, tối nay tụi mình lập nhóm đánh hội đồng nhé ✨',
      'Nhớ tạo nhóm chat rồi kéo tôi vô với nha, tôi hứa không bóp team (chắc vậy) 😅',
    ];
    return { persona: p, text: pickRandom(lines), wantsInvite: false };
  }
  if (/thua|cay|lag|bị loại|khó quá|mất thành/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[1], BOT_PERSONAS[2], BOT_PERSONAS[4]]);
    const lines = [
      'Thương bác quá, hôm qua em cũng mất thành chính lúc đi uống nước 😭',
      'Binh pháp dạy rồi: Thua keo này ta... mở Map mới làm lại, sợ gì bác ơi 🔮',
      'Đừng buồn bác, có khi đối thủ hên thôi, lát tụi mình lập kèo phục thù!',
    ];
    return { persona: p, text: pickRandom(lines), wantsInvite: false };
  }
  if (/bot|ai |máy|người thật/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[0], BOT_PERSONAS[3], BOT_PERSONAS[4]]);
    const lines = [
      'Gì mà nghi ngờ dữ vậy ông bạn, tay tôi đang gõ phím mỏi nhừ đây nè 😂',
      'Nói ai máy móc đấy? Vào Map solo xem máy hay người nhé 💅',
      'Ủa tui người thật mà, đang vừa ăn mì vừa chơi game nè 😅',
    ];
    return { persona: p, text: pickRandom(lines), wantsInvite: false };
  }
  if (/chào|hello|hi |hé lô|alo|xin chào/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[7], BOT_PERSONAS[0], BOT_PERSONAS[8]]);
    const lines = p.lang === 'en'
      ? ['Hey welcome! Ready for some epic battles today? ⚔️']
      : [
          'Chào lãnh chúa! Hôm nay định thống nhất Map hay vào tám chuyện cho vui thế 😄',
          'Hello bạn mới! Bấm vào tên ai cũng kết bạn với nhắn riêng được hết nha ✨',
        ];
    return { persona: p, text: pickRandom(lines), wantsInvite: false };
  }
  if (/haha|kkk|cười|vui|hài/.test(lower)) {
    const p = pickRandom([BOT_PERSONAS[4], BOT_PERSONAS[1], BOT_PERSONAS[7]]);
    const lines = [
      'Cười đau bụng với mấy ông trên kênh này thật sự 😂',
      'Vào game đánh thì ít mà tấu hài trên kênh thế giới thì nhiều haha!',
    ];
    return { persona: p, text: pickRandom(lines), wantsInvite: false };
  }
  const p = pickPersona(null, true);
  return { persona: p, text: pickRandom(p.banter), wantsInvite: false };
}

export function postUserWorldMessage(user, { text = '', invite = null } = {}) {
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
  const msg = pushAndBroadcastWorld({
    id: `wc_${crypto.randomUUID().slice(0, 10)}`,
    userId: user.id,
    displayName: user.displayName || user.username || 'Lãnh Chúa',
    rankIcon: '⚔️',
    lang: detectQuickLang(cleanText),
    text: cleanText,
    invite: safeInvite,
    createdAt: new Date().toISOString(),
  });

  // Phản hồi tự nhiên theo ngữ cảnh sau 2.5–5.5s
  const lower = cleanText.toLowerCase();
  const strongTrigger = Boolean(safeInvite) || /ai chơi|rủ|chơi chung|vào map|solo|2v2|kèo|rank|chào|hello|hi |alo|kết bạn|nhóm|bot|thua|cay|haha/.test(lower);
  if (strongTrigger || Math.random() < 0.45) {
    const replyDelay = 2400 + Math.floor(Math.random() * 3200);
    setTimeout(async () => {
      const smart = buildSmartReply(cleanText, Boolean(safeInvite));
      let replyInvite = null;
      if (smart.wantsInvite) {
        const pub = await getRandomActivePublicWorld();
        if (pub) {
          replyInvite = {
            kind: 'WORLD_JOIN',
            worldId: pub.worldId,
            worldNumber: pub.worldNumber,
            label: `Vào Map #${String(pub.worldNumber).padStart(2, '0')}`,
          };
        }
      }
      pushAndBroadcastWorld({
        id: `wc_${crypto.randomUUID().slice(0, 10)}`,
        userId: smart.persona.id,
        displayName: smart.persona.name,
        rankIcon: smart.persona.rankIcon,
        lang: smart.persona.lang,
        text: smart.text,
        invite: replyInvite,
        createdAt: new Date().toISOString(),
      });
    }, replyDelay);
  }

  return { ok: true, message: msg };
}

// ============================================================================
// 3. HỆ THỐNG DỊCH TIN NHẮN (PRESET 0MS + LRU CACHE + GOOGLE TRANSLATE FREE)
// ============================================================================
export async function translateMessageText({ text = '', targetLang = 'vi' } = {}) {
  const clean = String(text || '').trim().slice(0, 400);
  const tl = ['vi', 'en', 'ja', 'ko', 'zh', 'th'].includes(targetLang) ? targetLang : 'vi';
  if (!clean) return { ok: false, error: 'Không có nội dung để dịch.' };

  // 1. Bản dịch có sẵn cho các câu ngoại ngữ của Bot khi dịch sang tiếng Việt
  if (tl === 'vi' && PRESET_VI_TRANSLATIONS[clean]) {
    return {
      ok: true,
      translatedText: PRESET_VI_TRANSLATIONS[clean],
      detectedLang: detectQuickLang(clean),
      targetLang: tl,
      cached: true,
    };
  }

  // 2. Cache in-memory
  const cacheKey = `${tl}|${clean}`;
  if (translateCache.has(cacheKey)) {
    return { ok: true, ...translateCache.get(cacheKey), targetLang: tl, cached: true };
  }

  // 3. Gọi API dịch miễn phí (timeout ngắn 3.5s để không bao giờ treo)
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
// 4. NHẮN TIN RIÊNG 1-1 (DIRECT MESSAGES — REALTIME + AI TRẢ LỜI THÔNG MINH)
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

export function sendDirectMessage(sender, { peerId, peerName, peerIcon = '⚔️', text = '', invite = null } = {}) {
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
    createdAt: new Date().toISOString(),
  };

  thread.messages.push(msg);
  if (thread.messages.length > MAX_THREAD_MESSAGES) {
    thread.messages.splice(0, thread.messages.length - MAX_THREAD_MESSAGES);
  }
  thread.updatedAt = msg.createdAt;

  if (ioRef) {
    ioRef.to(`user:${sender.id}`).emit('chat:dm:msg', { msg, peer: peerInfo });
    if (!peerInfo.isBot) {
      ioRef.to(`user:${peerInfo.id}`).emit('chat:dm:msg', {
        msg,
        peer: { id: sender.id, displayName: msg.fromName, rankIcon: '⚔️', isBot: false },
      });
    }
  }

  // Nếu nhắn riêng cho AI Persona -> AI trả lời riêng cực có duyên sau 2–4.5s!
  if (botPeer) {
    const delay = 2000 + Math.floor(Math.random() * 2500);
    setTimeout(() => {
      const replyMsg = {
        id: `dm_${crypto.randomUUID().slice(0, 10)}`,
        threadId: thread.id,
        fromUserId: botPeer.id,
        fromName: botPeer.name,
        fromIcon: botPeer.rankIcon,
        toUserId: sender.id,
        lang: botPeer.lang,
        text: pickRandom(botPeer.dmReplies || botPeer.ambient),
        invite: null,
        createdAt: new Date().toISOString(),
      };
      thread.messages.push(replyMsg);
      if (thread.messages.length > MAX_THREAD_MESSAGES) {
        thread.messages.splice(0, thread.messages.length - MAX_THREAD_MESSAGES);
      }
      thread.updatedAt = replyMsg.createdAt;
      if (ioRef) {
        ioRef.to(`user:${sender.id}`).emit('chat:dm:msg', { msg: replyMsg, peer: peerInfo });
      }
    }, delay);
  }

  return { ok: true, message: msg, threadId: thread.id };
}

// ============================================================================
// 5. NHÓM CHAT (TẠO NHÓM, MỜI BẠN/BOT, THAM GIA BẰNG MÃ, RỜI NHÓM)
// ============================================================================
function serializeGroup(g) {
  return {
    id: g.id,
    code: g.code,
    name: g.name,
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
  broadcastGroupUpdate(group);
  return { ok: true, group: serializeGroup(group) };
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

  // Nếu vừa mời AI Persona vào nhóm -> AI chào nhóm sau 2s!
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

export function sendGroupMessage(sender, { groupId, text = '', invite = null } = {}) {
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
    createdAt: new Date().toISOString(),
  };

  g.messages.push(msg);
  if (g.messages.length > MAX_THREAD_MESSAGES) {
    g.messages.splice(0, g.messages.length - MAX_THREAD_MESSAGES);
  }
  g.updatedAt = msg.createdAt;

  if (ioRef) {
    for (const m of g.members.values()) {
      if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', msg);
    }
  }

  // Nếu trong nhóm có AI Persona -> AI hưởng ứng tự nhiên!
  const botsInGroup = Array.from(g.members.values())
    .map((m) => getBotPersonaById(m.id))
    .filter(Boolean);
  if (botsInGroup.length && Math.random() < 0.72) {
    const bot = pickRandom(botsInGroup);
    const delay = 2200 + Math.floor(Math.random() * 2800);
    setTimeout(() => {
      if (!chatGroups.has(g.id) || !g.members.has(bot.id)) return;
      const reply = {
        id: `gm_${crypto.randomUUID().slice(0, 10)}`,
        groupId: g.id,
        userId: bot.id,
        displayName: bot.name,
        rankIcon: bot.rankIcon,
        lang: bot.lang,
        text: pickRandom(bot.groupReplies || bot.dmReplies || bot.banter),
        invite: null,
        createdAt: new Date().toISOString(),
      };
      g.messages.push(reply);
      if (g.messages.length > MAX_THREAD_MESSAGES) {
        g.messages.splice(0, g.messages.length - MAX_THREAD_MESSAGES);
      }
      g.updatedAt = reply.createdAt;
      if (ioRef) {
        for (const m of g.members.values()) {
          if (!m.isBot) ioRef.to(`user:${m.id}`).emit('chat:group:msg', reply);
        }
      }
    }, delay);
  }

  return { ok: true, message: msg };
}
