/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0
 * Developed by Phan Thành Đạt
 * © 2026 Phan Thành Đạt. All rights reserved.
 * ----------------------------------------------------------------------------
 * File cấu hình công khai cho GitHub Pages.
 * TUYỆT ĐỐI KHÔNG nhúng mật khẩu, token, secret hoặc dữ liệu nhân sự tại đây.
 * ============================================================================
 */

window.SPX_CONFIG = Object.freeze({
  SYSTEM_NAME: 'SPX – TELE LINE MANAGEMENT V2.0',
  VERSION: '2.0.0',
  AUTHOR: 'Phan Thành Đạt',
  DEVELOPED_BY: 'Developed by Phan Thành Đạt',
  COPYRIGHT: '© 2026 Phan Thành Đạt. All rights reserved.',

  // Dán URL Web App (/exec) từ Chương 2 vào đây sau khi triển khai
  // Người dùng cũng có thể cấu hình tại màn hình Đăng nhập (lưu cục bộ trên trình duyệt)
  DEFAULT_API_URL: '',

  // Cấu hình sơ đồ bắt buộc: 40 Tele (4 hàng x 10 Tele), 2 băng chuyền trung tâm về CBS
  TELE_LAYOUT: Object.freeze({
    TOTAL_REQUIRED_TELE: 40,
    PHASE_1_ROW_1: ['01','02','03','04','05','06','07','08','09','10'],
    PHASE_1_ROW_2: ['11','12','13','14','15','16','17','18','19','20'],
    PHASE_2_ROW_3: ['21','22','23','24','25','26','27','28','29','30'],
    PHASE_2_ROW_4: ['31','32','33','34','35','36','37','38','39','40'],
    DESTINATION_LABEL: 'CBS'
  }),

  // Chu kỳ đồng bộ nền khuyến nghị (ms) - tránh gọi API liên tục
  POLL_INTERVAL_MS: 60000,
  REQUEST_TIMEOUT_MS: 20000,
  STAFF_PAGE_SIZE: 50
});
