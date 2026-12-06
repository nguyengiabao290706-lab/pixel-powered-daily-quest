# Notebook thay Journal

## Phần người dùng thấy

- Đổi tab **Journal** thành **Notebook**, giữ `/journal` chuyển hướng sang `/notebook` để liên kết cũ không hỏng.
- Tạo kệ ghi chú có tìm kiếm, nhóm trang cha/con, nút tạo trang, đổi tên, xóa và đồng bộ; giao diện dùng giấy, màu pastel, khung và chữ hiện có của Daily Quest.
- Trang soạn thảo hỗ trợ tiêu đề, đoạn văn, heading, danh sách, việc cần làm, quote, callout, code, divider, thụt dòng và định dạng chữ.
- Tự lưu vào Notion sau khi ngừng gõ, có trạng thái lưu, nút lưu/đồng bộ, cảnh báo khi Notion đổi đồng thời và không ghi đè nếu chưa xác nhận.
- Chỉ chủ tài khoản Daily Quest được dùng kết nối Notion; người chưa đăng nhập thấy lời mời đăng nhập.
- Phần giao diện design vẫn giống vibe của tab journal cũ: cute pixel style, note trên giấy kẻ ngang....

## Kỹ thuật

- Dùng các server function Notion đã có, chỉnh việc tạo trang để luôn cần một trang Notion cha hợp lệ.
- Dùng TanStack Query cho danh sách và nội dung trang; tải block lồng nhau, dựng save plan bằng các hàm thuần trong `notebook.ts`.
- Thêm kiểm thử cho các quy tắc đổi/sửa/xóa block và chuyển hướng Journal.
- Đăng nhập trong preview, kiểm tra đọc trang thật, tạo–sửa–đọc lại–dọn trang thử và kiểm tra bố cục desktop/mobile.