/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0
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
  SYSTEM_NAME: 'SPX – TELE LINE MANAGEMENT V3.0',
  VERSION: '3.0.0',
  AUTHOR: 'Phan Thành Đạt',
  DEVELOPED_BY: 'Developed by Phan Thành Đạt',
  COPYRIGHT: '© 2026 Phan Thành Đạt. All rights reserved.',

  API_URL: 'https://script.google.com/macros/s/AKfycbw65MjpZtgCDKDJrYgTu6rMLuMwb6VqeyMIrEK7XvNxOQfbCr-IPsjvHlBkW-RjS7uGcA/exec',

  DOCK_LAYOUT: Object.freeze({
    TOTAL_DOCKS: 45,
    PHASE_1_ROW_1: ['01','02','03','04','05','06','07','08','09','10'],
    PHASE_1_ROW_2: ['11','12','13','14','15','16','17','18','19','20','21'],
    PHASE_2_ROW_3: ['22','23','24','25','26','27','28','29','30','31','32','33'],
    PHASE_2_ROW_4: ['34','35','36','37','38','39','40','41','42','43','44','45'],
    DESTINATION_LABEL: 'CBS'
  }),

  REQUEST_TIMEOUT_MS: 18000,
  MAX_RETRIES: 2,
  RETRY_DELAY_MS: 900,
  STAFF_PAGE_SIZE: 50,
  STAFF_CACHE_TTL_MS: 6 * 60 * 60 * 1000,
  COT_ITEMS: Object.freeze(['CBS Phase 1', 'High-Value', 'Xá Tròn Lăn', 'Bao nhỏ'])
});
