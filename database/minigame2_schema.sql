-- ============================================================================
-- MINIGAME 2 (CHIẾN THẾ LỰC / CONQUEST) — SCHEMA TRÍCH XUẤT ĐỘC LẬP
-- Nguồn: D:\ThaiThu\Websitemain\thaithu.sql (chỉ đọc, không sửa bản gốc)
-- Ngày trích xuất: 2026-12-18
-- Gồm 8 bảng: worldstate, user, phe, thanh, tuonglinh, daoquan, trandanh, eventlog
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `chien_the_luc`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE `chien_the_luc`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `worldstate`;
CREATE TABLE `worldstate` (
  `id` int NOT NULL DEFAULT '1',
  `ngayHienTai` int NOT NULL DEFAULT '1',
  `lastTickAt` datetime(3) DEFAULT NULL,
  `nextTickAt` datetime(3) DEFAULT NULL,
  `isTickRunning` tinyint(1) NOT NULL DEFAULT '0',
  `tickLockAt` datetime(3) DEFAULT NULL,
  `updatedAt` datetime(3) NOT NULL,
  `kinhTeBatDauAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `kinhTeDangChay` tinyint(1) NOT NULL DEFAULT '0',
  `kinhTeLockAt` datetime(3) DEFAULT NULL,
  `kinhTeLastAt` datetime(3) DEFAULT NULL,
  `muaKinhTe` int NOT NULL DEFAULT '1',
  `namKinhTe` int NOT NULL DEFAULT '1',
  `quocKho` int NOT NULL DEFAULT '0',
  `namNhanTai` int NOT NULL DEFAULT '1',
  `muaThueHoangGia` int NOT NULL DEFAULT '1',
  `namThueHoangGia` int NOT NULL DEFAULT '1',
  `quocKhoVang` int NOT NULL DEFAULT '2500',
  `vatPhamHoangGia` json DEFAULT NULL,
  `mauSacChau` json DEFAULT NULL,
  `lastSkippedAt` datetime(3) DEFAULT NULL,
  `timeSkipRunning` tinyint(1) NOT NULL DEFAULT '0',
  `timeSkipStartedAt` datetime(3) DEFAULT NULL,
  `timeSkipProgress` int NOT NULL DEFAULT '0',
  `timeSkipError` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `totalSkippedHours` int NOT NULL DEFAULT '0',
  `phienBanDiaDo` json DEFAULT NULL,
  `tienTeDaChuanHoa` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `user`;
CREATE TABLE `user` (
  `id` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `passwordHash` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `displayName` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `systemRole` enum('ADMIN','KING','GOVERNOR','OFFICIAL') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GOVERNOR',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `lastActiveAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `User_email_key` (`email`),
  KEY `User_systemRole_isActive_idx` (`systemRole`,`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `phe`;
CREATE TABLE `phe` (
  `id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ten` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tenChuCong` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mauChinh` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '#b8403a',
  `mauPhu` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '#e8c879',
  `bieuTuong` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '漢',
  `moTa` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nganKho` int NOT NULL DEFAULT '30000',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `Phe_slug_key` (`slug`),
  UNIQUE KEY `Phe_ten_key` (`ten`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `thanh`;
CREATE TABLE `thanh` (
  `id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ten` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `moTa` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `danSo` int NOT NULL DEFAULT '12000',
  `soHo` int NOT NULL DEFAULT '3000',
  `thueSuat` decimal(5,4) NOT NULL DEFAULT '0.1200',
  `khoLuong` int NOT NULL DEFAULT '80000',
  `nganKho` int NOT NULL DEFAULT '25000',
  `danY` int NOT NULL DEFAULT '72',
  `uyTin` int NOT NULL DEFAULT '50',
  `loaiDiaHinh` enum('SONG','DONG_BANG','NUI','RUNG','BIEN','HO','SA_MAC','DOI') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DONG_BANG',
  `trangThaiAnNinh` enum('HOA_BINH','CANH_BAO','CHIEN_TRANH') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HOA_BINH',
  `toaDoX` double NOT NULL,
  `toaDoY` double NOT NULL,
  `aiTuTri` tinyint(1) NOT NULL DEFAULT '1',
  `phongCachAI` enum('CAN_TRONG','NHAN_DUC','THAM_VONG','THUC_DUNG','CHIEN_LUOC','THUONG_GIA','HOC_GIA','DOC_DOAN') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CAN_TRONG',
  `ngayHienTai` int NOT NULL DEFAULT '1',
  `lastTickAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `chau` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TU_LE',
  `vungKiemSoat` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TU_LE',
  `hienNhan` tinyint(1) NOT NULL DEFAULT '0',
  `khuVuc` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loaiDiaDiem` enum('DO_THANH','THANH_TRI','QUAN_AI','CANG_THI') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'THANH_TRI',
  `mauDanhDau` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tenThaiThu` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `capDoThanh` int NOT NULL DEFAULT '1',
  `kinhNghiemThanh` int NOT NULL DEFAULT '0',
  `sanLuongGio` int NOT NULL DEFAULT '0',
  `thuNhapNam` int NOT NULL DEFAULT '0',
  `doPhonVinh` int NOT NULL DEFAULT '55',
  `pheId` int DEFAULT NULL,
  `phongThu` int NOT NULL DEFAULT '100',
  `triAn` int NOT NULL DEFAULT '70',
  `capChuyenMon` int NOT NULL DEFAULT '1',
  `chuyenMon` enum('CANH_TAC','KHAI_KHOANG','THU_CONG','QUAN_SU','THUONG_MAI','HOC_THUAT','HANG_HAI') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CANH_TAC',
  `diemChuyenMon` int NOT NULL DEFAULT '0',
  `vang` int NOT NULL DEFAULT '250',
  `haoHoanThanhAt` datetime(3) DEFAULT NULL,
  `haoPhongThu` int NOT NULL DEFAULT '0',
  `capTuongThanh` int NOT NULL DEFAULT '1',
  `doBenTuongThanh` int NOT NULL DEFAULT '100',
  `aiHoTroKhiVang` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `Thanh_slug_key` (`slug`),
  UNIQUE KEY `Thanh_ten_key` (`ten`),
  KEY `Thanh_loaiDiaHinh_idx` (`loaiDiaHinh`),
  KEY `Thanh_trangThaiAnNinh_idx` (`trangThaiAnNinh`),
  KEY `Thanh_aiTuTri_idx` (`aiTuTri`),
  KEY `Thanh_chau_idx` (`chau`),
  KEY `Thanh_pheId_idx` (`pheId`),
  KEY `Thanh_chuyenMon_capChuyenMon_idx` (`chuyenMon`,`capChuyenMon`),
  KEY `Thanh_vungKiemSoat_idx` (`vungKiemSoat`),
  KEY `Thanh_aiHoTroKhiVang_idx` (`aiHoTroKhiVang`),
  CONSTRAINT `Thanh_pheId_fkey` FOREIGN KEY (`pheId`) REFERENCES `phe` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=157 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `tuonglinh`;
CREATE TABLE `tuonglinh` (
  `id` int NOT NULL AUTO_INCREMENT,
  `thanhId` int NOT NULL,
  `ten` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `capDo` int NOT NULL DEFAULT '1',
  `thongLinh` int NOT NULL DEFAULT '55',
  `muuLuoc` int NOT NULL DEFAULT '55',
  `triLuc` int NOT NULL DEFAULT '55',
  `trungThanh` int NOT NULL DEFAULT '70',
  `soTruong` enum('BO_BINH','THUONG_BINH','CUNG_THU','NO_BINH','KY_BINH','KY_XA','THUY_BINH','CONG_THANH','HO_VE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `dangSong` tinyint(1) NOT NULL DEFAULT '1',
  `danhTieng` int NOT NULL DEFAULT '10',
  `kinhNghiem` int NOT NULL DEFAULT '0',
  `ngayMat` datetime(3) DEFAULT NULL,
  `thanhThao` json DEFAULT NULL,
  `tuoi` int NOT NULL DEFAULT '28',
  `thamVong` int NOT NULL DEFAULT '45',
  `uyTinQuanDoi` int NOT NULL DEFAULT '40',
  `chienCong` int NOT NULL DEFAULT '0',
  `thatBai` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `TuongLinh_thanhId_thongLinh_idx` (`thanhId`,`thongLinh`),
  KEY `TuongLinh_thanhId_trungThanh_thamVong_idx` (`thanhId`,`trungThanh`,`thamVong`),
  CONSTRAINT `TuongLinh_thanhId_fkey` FOREIGN KEY (`thanhId`) REFERENCES `thanh` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1272 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `daoquan`;
CREATE TABLE `daoquan` (
  `id` int NOT NULL AUTO_INCREMENT,
  `thanhId` int NOT NULL,
  `binhChung` enum('BO_BINH','THUONG_BINH','CUNG_THU','NO_BINH','KY_BINH','KY_XA','THUY_BINH','CONG_THANH','HO_VE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `soLuong` int NOT NULL DEFAULT '0',
  `capDo` int NOT NULL DEFAULT '1',
  `tinhNhue` int NOT NULL DEFAULT '20',
  `siKhi` int NOT NULL DEFAULT '70',
  `trangBi` int NOT NULL DEFAULT '55',
  `dangThuThanh` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `thuongBinh` int NOT NULL DEFAULT '0',
  `tuTranTichLuy` int NOT NULL DEFAULT '0',
  `daoNguTichLuy` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `DaoQuan_thanhId_binhChung_capDo_key` (`thanhId`,`binhChung`,`capDo`),
  KEY `DaoQuan_thanhId_soLuong_idx` (`thanhId`,`soLuong`),
  KEY `DaoQuan_thanhId_binhChung_idx` (`thanhId`,`binhChung`)
) ENGINE=InnoDB AUTO_INCREMENT=2624 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `trandanh`;
CREATE TABLE `trandanh` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ten` varchar(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `thanhTanCongId` int DEFAULT NULL,
  `thanhPhongThuId` int DEFAULT NULL,
  `lyDo` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `diaHinh` enum('SONG','DONG_BANG','NUI','RUNG','BIEN','HO','SA_MAC','DOI') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `thoiTiet` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'QUANG_DANG',
  `tranDiaTanCong` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CAN_THAN',
  `tranDiaPhongThu` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CO_THU',
  `trangThai` enum('DU_KIEN','DANG_DIEN_RA','DA_KET_THUC','DA_HUY') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DU_KIEN',
  `cheDo` enum('NGAU_NHIEN','ADMIN_CHON') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NGAU_NHIEN',
  `lucLuongTanCong` json NOT NULL,
  `lucLuongPhongThu` json NOT NULL,
  `vienTroTanCong` json DEFAULT NULL,
  `vienTroPhongThu` json DEFAULT NULL,
  `luongThaoTanCong` int NOT NULL,
  `luongThaoPhongThu` int NOT NULL,
  `tiLeTanCong` double NOT NULL DEFAULT '50',
  `diemTanCong` double NOT NULL DEFAULT '0',
  `diemPhongThu` double NOT NULL DEFAULT '0',
  `ketQua` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pheThang` varchar(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cuonNgauNhien` double DEFAULT NULL,
  `baoCao` json DEFAULT NULL,
  `adminCanThiep` tinyint(1) NOT NULL DEFAULT '0',
  `nguoiPhanXu` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `batDauAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `ketThucAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `congKichAt` datetime(3) DEFAULT NULL,
  `daGuiCauVien` tinyint(1) NOT NULL DEFAULT '0',
  `giaiDoan` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CHUAN_BI',
  `loiKeuGoiVienTro` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `thoiGianChuanBiGio` double NOT NULL DEFAULT '0.25',
  `hanhQuanTanCongId` int DEFAULT NULL,
  `lucLuongDaXuatPhat` tinyint(1) NOT NULL DEFAULT '0',
  `thoiGianHanhQuanGio` double NOT NULL DEFAULT '0',
  `hiepHienTai` int NOT NULL DEFAULT '0',
  `hiepToiDa` int NOT NULL DEFAULT '24',
  `hiepKetThucAt` datetime(3) DEFAULT NULL,
  `phuongAnTanCong` json DEFAULT NULL,
  `phuongAnPhongThu` json DEFAULT NULL,
  `tinhTrangCongThanh` json DEFAULT NULL,
  `tieuHaoTichLuy` json DEFAULT NULL,
  `tinhTrangDoanhTrai` json DEFAULT NULL,
  `ketThucLyDo` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `TranDanh_trangThai_batDauAt_idx` (`trangThai`,`batDauAt`),
  KEY `TranDanh_thanhTanCongId_fkey` (`thanhTanCongId`),
  KEY `TranDanh_thanhPhongThuId_fkey` (`thanhPhongThuId`),
  KEY `TranDanh_giaiDoan_congKichAt_idx` (`giaiDoan`,`congKichAt`),
  KEY `TranDanh_trangThai_hiepKetThucAt_idx` (`trangThai`,`hiepKetThucAt`),
  CONSTRAINT `TranDanh_thanhPhongThuId_fkey` FOREIGN KEY (`thanhPhongThuId`) REFERENCES `thanh` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `TranDanh_thanhTanCongId_fkey` FOREIGN KEY (`thanhTanCongId`) REFERENCES `thanh` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=252 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `eventlog`;
CREATE TABLE `eventlog` (
  `id` int NOT NULL AUTO_INCREMENT,
  `thanhId` int DEFAULT NULL,
  `loai` varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tieuDe` varchar(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `noiDung` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mucDo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'info',
  `visibility` enum('PUBLIC','CITY_ONLY','COURT_ONLY') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PUBLIC',
  `metadata` json DEFAULT NULL,
  `ngayTheGioi` int NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `EventLog_thanhId_createdAt_idx` (`thanhId`,`createdAt`),
  KEY `EventLog_visibility_createdAt_idx` (`visibility`,`createdAt`),
  CONSTRAINT `EventLog_thanhId_fkey` FOREIGN KEY (`thanhId`) REFERENCES `thanh` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=96114 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DỮ LIỆU MẪU TỐI GIẢN (từ thaithu.sql gốc không chứa câu lệnh INSERT)
-- ============================================================================
INSERT IGNORE INTO `worldstate` (`id`, `ngayHienTai`, `namKinhTe`, `updatedAt`)
VALUES (1, 1, 1, NOW());

INSERT IGNORE INTO `phe` (`id`, `slug`, `ten`, `tenChuCong`, `mauChinh`, `bieuTuong`, `updatedAt`)
VALUES
  (1, 'tu-le', 'Tư Lệ', 'Thái Thú Tư Lệ', '#b23f83', '漢', NOW()),
  (2, 'kinh-chau', 'Kinh Châu', 'Lưu Biểu', '#bd4e32', '荊', NOW()),
  (3, 'duong-chau', 'Dương Châu', 'Tôn Quyền', '#2d9a91', '吳', NOW());

SET FOREIGN_KEY_CHECKS = 1;
