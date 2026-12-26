# SPX – TELE LINE MANAGEMENT V2.1

**Developed by Phan Thành Đạt**  
**© 2026 Phan Thành Đạt. All rights reserved.**

- **MAN (Super Admin khởi tạo):** Phan Thành Đạt  
- **AM (Giám sát & Nghiệm thu):** Gust  
- **DEV (Triển khai):** Gemini  

## Hướng dẫn nâng cấp nhanh từ V2.0 lên V2.1
1. **Google Apps Script:**
   - Thêm 2 file mới trong thư mục `apps_script_v2.1/`: `06_AuthAndStaffApi.gs` và `07_SyncDockAndCot_V21.gs`.
   - Cập nhật `doGet(e)` và `doPost(e)` trong `05_ApiAndTriggers.gs` theo `05_ApiRouter_V21_Snippet.gs`.
   - Đổi mật khẩu khởi tạo trong `initSuperAdminPhanThanhDat()` rồi chạy **1 lần**.
   - Chạy **1 lần** hàm `syncLineConfigV21()` để đồng bộ Line 21 sang `Tele Phase 2`.
   - Bấm **Triển khai → Quản lý bản triển khai → Phiên bản mới → Triển khai**.
2. **GitHub Pages (`spx-tele-line-management`):**
   - Dán URL Web App `/exec` vào `API_URL` trong `config.js`.
   - Cập nhật toàn bộ file `index.html`, `config.js`, `css/styles.css`, `js/*.js` (KHÔNG upload thư mục `apps_script_v2.1/` lên GitHub công khai).
