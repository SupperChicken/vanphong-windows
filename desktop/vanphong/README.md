# Văn Phòng Gọn cho Windows

Bản cài Windows của [Văn Phòng Gọn](https://orvane.vn/vanphong/) (Word, Excel, PowerPoint, PDF), bọc bằng Electron. Chạy hoàn toàn offline, không mở cổng mạng, mọi truy cập http/https từ trang đều bị chặn.

## Cách hoạt động
- `scripts/prepare-www.js` gom `public/vanphong/` và các file gốc site mà trang cần (favicon, icon) vào `www/`. Bỏ service worker (app đã có bản offline), thay `ttt-log.js` bằng bản rỗng, bỏ nút tải khỏi hub trong app.
- `src/main.js` nạp trang qua giao thức riêng `app://local/`. Mỗi công cụ mở cửa sổ riêng, menu tiếng Việt (Tệp, Sửa, Xem, Trợ giúp), hộp thoại Mở/Lưu là hộp thoại gốc của Windows (tải file về luôn hỏi nơi lưu).
- Nhấp đúp file: Windows chạy `VanPhongGon.exe "đường-dẫn"`. `main.js` chọn công cụ theo đuôi file, `src/handoff.html` ghi file vào cơ chế handoff có sẵn của hub (IndexedDB `vpg-handoff`) rồi mở công cụ. `.doc`, `.odt`, `.rtf`, `.ppt`, `.odp`: nếu máy đã cài LibreOffice, `src/libreoffice.js` đổi sang `.docx`/`.pptx` (giữ định dạng). Chưa cài thì `.doc`, `.odt`, `.rtf` được `src/convert.js` đổi sang HTML (chỉ chữ và đoạn); `.ppt`, `.odp` cần LibreOffice.
- Liên kết file: docx doc odt rtf md → Văn bản; xlsx xls xlsm csv ods → Bảng tính; pptx → Trình chiếu; pdf → PDF.

## Build
Build chính thức chạy trên GitHub Actions (`.github/workflows/vanphong-desktop.yml`, máy Windows): đóng gói NSIS + portable, cài thử im lặng, kiểm tra lối tắt và liên kết file, chạy kiểm thử đầu-cuối (`tests/e2e.js`, Playwright), mở lại file đã lưu bằng LibreOffice, gỡ cài và kiểm tra sạch, chạy thử portable. Phát hành: chạy workflow bằng `workflow_dispatch` với `release = true`.

Build cục bộ trên Windows:
```
cd desktop/vanphong
npm ci
npm run icons   # chỉ khi đổi favicon.svg
npm run dist    # ra dist/VanPhongGon-Setup-x.y.z.exe và VanPhongGon-Portable-x.y.z.exe
```

## Ký số
Chưa có chứng chỉ ký số nên bản build không ký. Windows SmartScreen có thể hiện "Windows đã bảo vệ PC của bạn": bấm "Thông tin thêm" rồi "Vẫn chạy". Khi có chứng chỉ, đặt `CSC_LINK` và `CSC_KEY_PASSWORD` trong GitHub secrets và electron-builder sẽ tự ký.

## Ghi chú
- Bản cài dùng trình cài có bước chọn thư mục (không phải cài một cú nhấp); cài theo người dùng, không cần quyền quản trị.
- Bản portable không đăng ký liên kết file; kéo thả file lên exe hoặc dùng menu Tệp > Mở tệp.
- Dung lượng khoảng 125 MB nên không đặt được trong `public/` (Cloudflare giới hạn 25 MB mỗi file); bản phát hành nằm ở GitHub Releases.
