/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.1
 * Developed by Phan Thành Đạt
 * © 2026 Phan Thành Đạt. All rights reserved.
 * ----------------------------------------------------------------------------
 * File cấu hình công khai cho GitHub Pages.
 * - Tự động kết nối API Apps Script đã cấu hình tại API_URL (người dùng không
 *   cần nhập tay đường dẫn Apps Script).
 * - TUYỆT ĐỐI KHÔNG nhúng mật khẩu, token, salt hoặc dữ liệu nhân viên tại đây.
 * ============================================================================
 */

window.SPX_CONFIG = Object.freeze({
  SYSTEM_NAME: 'SPX – TELE LINE MANAGEMENT V2.1',
  VERSION: '2.1.0',
  AUTHOR: 'Phan Thành Đạt',
  DEVELOPED_BY: 'Developed by Phan Thành Đạt',
  COPYRIGHT: '© 2026 Phan Thành Đạt. All rights reserved.',

  // Dán đúng 1 lần URL Web App (/exec) đã triển khai ở Chương 2 / V2.1 vào đây:
  API_URL: 'https://script.google.com/macros/s/AKfycbw65MjpZtgCDKDJrYgTu6rMLuMwb6VqeyMIrEK7XvNxOQfbCr-IPsjvHlBkW-RjS7uGcA/exec',

  // Bố cục 40 Dock bắt buộc: 4 hàng x 10 Dock, 2 băng chuyền trung tâm hướng về CBS
  // Mã định danh nội bộ '01'..'40' giữ cố định để không mất liên kết dữ liệu & lịch sử cũ.
  // Tên hiển thị (Dock 2-1, Dock 2-2...) luôn đọc trực tiếp từ LINE_CONFIG trên Google Sheets.
  DOCK_LAYOUT: Object.freeze({
    TOTAL_DOCKS: 40,
    PHASE_1_ROW_1: ['01','02','03','04','05','06','07','08','09','10'],
    PHASE_1_ROW_2: ['11','12','13','14','15','16','17','18','19','20'],
    PHASE_2_ROW_3: ['21','22','23','24','25','26','27','28','29','30'],
    PHASE_2_ROW_4: ['31','32','33','34','35','36','37','38','39','40'],
    DESTINATION_LABEL: 'CBS'
  }),

  // Cấu hình hiệu năng & đồng bộ (SPX-06)
  REQUEST_TIMEOUT_MS: 18000,
  MAX_RETRIES: 2,
  RETRY_DELAY_MS: 900,
  STAFF_PAGE_SIZE: 50,
  STAFF_CACHE_TTL_MS: 6 * 60 * 60 * 1000, // 6 giờ cache cục bộ các Ops ID đã quét
  COT_ITEMS: Object.freeze(['CBS Phase 1', 'High-Value', 'Xá Tròn Lăn', 'Bao nhỏ'])
});
