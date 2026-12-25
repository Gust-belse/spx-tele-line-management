# SPX – TELE LINE MANAGEMENT V2.0

**Developed by Phan Thành Đạt**  
**© 2026 Phan Thành Đạt. All rights reserved.**

- **MAN:** Phan Thành Đạt  
- **AM (Giám sát & Nghiệm thu):** Gust  
- **DEV (Triển khai):** Gemini  

## 1. Triển khai Repository mới (Độc lập hoàn toàn với website cũ)
1. Tạo Repository GitHub mới mang tên `spx-tele-line-management` (Public hoặc GitHub Pages enabled).
2. Tải toàn bộ mã nguồn trong gói này lên nhánh `main` (KHÔNG tải thư mục `gas_patch_optional/` lên nếu không cần, và KHÔNG lưu mật khẩu/token vào `config.js`).
3. Vào **Settings → Pages → Build and deployment**:
   - Source: `Deploy from a branch`
   - Branch: `main` / `/ (root)` → **Save**.
4. Mở đường dẫn GitHub Pages mới: `https://<username>.github.io/spx-tele-line-management/`.

## 2. Khôi phục phiên bản ổn định (Rollback)
- Luôn tạo Git Tag sau mỗi đợt nghiệm thu (ví dụ: `git tag -a v2.0.0 -m "Release V2.0"`).
- Nếu phát sinh lỗi sau cập nhật, khôi phục tức thì bằng `git revert <commit>` hoặc chuyển nhánh `main` về tag ổn định trước đó.
