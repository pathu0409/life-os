# Yêu cầu: làm lại phần quản lý task của Life OS

Tài liệu giao việc cho người (hoặc AI) thực hiện. Chi tiết nền của hệ thống nằm ở `SYSTEM.md`.
Khi `SYSTEM.md` và code khác nhau thì **code là đúng**.

## 1. Việc cần làm

1. **Thay đổi toàn bộ bố cục** hai phần sau. Chủ dự án không hài lòng với bố cục hiện tại:
   - Cửa sổ **Mục & Đơn Giá** (`apps/web/src/components/jobs/JobManagerModal.tsx`, `JobActivityPanel.tsx`).
   - Trang **Công việc** (`apps/web/src/components/tasks/TaskListPage.tsx`).
2. **Phân cấp rõ ràng 4 hình thức của một buổi dạy** (mục 3). Đây là yêu cầu quan trọng nhất.
3. Giữ nguyên mọi quy tắc nghiệp vụ ở mục 5.

Phong cách mong muốn: **đơn giản nhưng đẹp, không màu mè**, không nhồi khối trang trí.
Nên đưa phác thảo bố cục cho chủ dự án duyệt trước khi viết code.

## 2. Phân cấp dữ liệu hiện có

```
Danh mục (categories)      bắt buộc    ví dụ: Công việc, Cá nhân, Giải trí
 └─ Mục (jobs)             tuỳ chọn    ví dụ: MindX, VAS, Gym      ← khai cách tính tiền, đơn giá
     └─ Mục con / Lớp      tuỳ chọn    ví dụ: Lớp 9A1              ← được đè đơn giá, số tiết
         (job_activities)
         └─ Buổi (tasks)               một lần trên lịch
             └─ Hình thức              LEC / Dạy thay / Dạy bù / Judge  ← mục 3
```

`Job` không nhất thiết có lương (Gym là `payModel: 'none'`).

## 3. Bốn hình thức của một lớp học

Với một lớp, mỗi buổi phải thuộc **đúng một** trong bốn hình thức. Hình thức phải:
chọn được khi tạo/sửa, **được lưu lại**, hiện rõ trên thẻ lịch, danh sách task, danh sách buổi
và bảng công, và lọc/cộng tổng được theo từng loại.

| Hình thức | Ý nghĩa | Lặp lại | Đánh số buổi | Hiện trạng trong code |
|---|---|---|---|---|
| **LEC (dạy chính)** | Lớp mình phụ trách, khoá nhiều buổi | Hàng tuần, đủ N buổi thì dừng (mặc định 14) | Có, "Buổi x/N" | Có. Suy ra từ `isRecurring`, không có trường riêng |
| **Dạy thay (Supply)** | Mình dạy thay người khác 1 buổi | Không | Tuỳ chọn, đặt được số bắt đầu | Có nút chọn nhưng **không lưu dấu** trên buổi đã ghi |
| **Dạy bù** | Buổi bù cho một buổi, hoặc bù thêm | Không | Chiếm số theo thứ tự thời gian | Có, cờ `isMakeup` |
| **Judge (giám khảo)** | Mình làm giám khảo, không đứng lớp | Đề xuất: không | Đề xuất: không chiếm số | **Chưa có, cần làm mới** |

Code hiện tại: `ClassKindPicker.tsx` (kiểu `ClassKind = 'lec' | 'supply' | 'makeup'`) và `TaskModal.tsx`
(`classKind`, `chooseClassKind`).

### Cần làm cho phần này
- Thêm một trường lưu hình thức (đề xuất `session_kind`: `lec | supply | makeup | judge`) bằng migration mới
  `supabase/migrations/0014_*.sql`, chạy lại nhiều lần không lỗi.
- Chuyển dữ liệu cũ: `is_makeup = true` thành `makeup`; buổi lặp của một lớp thành `lec`.
  Buổi lẻ khác không xác định được là dạy thay hay không, nên để trống, không tự đoán.
- Cập nhật đồng bộ: kiểu trong `packages/core/src/types`, `api/tasksApi.ts`, `store/taskStore.ts`
  (tách buổi, sửa theo phạm vi, sao chép lịch), `earnings.ts`, `classSessions.ts`, `timesheet.ts`, `csv.ts`.
- Bổ sung test Vitest cho từng hình thức.

### Chưa chốt, phải hỏi chủ dự án trước khi làm
1. Judge tính tiền thế nào: đơn giá riêng theo Mục, nhập tay từng buổi, hay theo đơn giá lớp?
2. Dạy thay tính đơn giá thường hay có đơn giá/tỉ lệ riêng?
3. Judge có bắt buộc gắn với một lớp không, hay chỉ cần gắn với Mục (ví dụ cuộc thi, buổi demo)?
4. Judge có tính vào tiến độ "x/N" của khoá không? (đề xuất: không)

**Đừng nhầm:** "GV khác dạy thay" khi bấm **Nghỉ** (`covered`) là chiều ngược lại: buổi của mình do
người khác dạy, mình được 0đ, buổi vẫn giữ số. Hình thức "Dạy thay" ở bảng trên là **mình** dạy hộ.

## 4. Chức năng hiện có, bố cục mới phải giữ đủ

### Mục & Đơn Giá
- Mục nhóm theo danh mục; thêm, sửa, xoá mục; chọn màu.
- 6 cách tính tiền: không lương, theo giờ, theo tiết (35/45/60 phút), khoán buổi, linh động, lương tháng
  (có từ tháng / đến tháng).
- Tỉ lệ % cho buổi dạy bù.
- Lớp: thêm, sửa, xoá; đơn giá riêng, số tiết riêng; danh sách việc sau mỗi buổi (mỗi dòng một việc).
- Tiến độ từng lớp ("Buổi 9/14"), lớp hoàn tất ẩn mặc định và có nút hiện lại.
- Mở được từ form task ("Mục mới…") với danh mục đã khoá sẵn; phím tắt `J`.

### Trang Công việc
- Tìm theo tên, lớp, mục, ghi chú (không phân biệt dấu).
- Lọc theo danh mục và trạng thái: Đang chạy / Đã kết thúc / Tất cả, có số đếm.
- Mỗi dòng: tên, lịch (thứ, giờ, ngày bắt đầu, số buổi), đường dẫn Danh mục › Mục › Lớp,
  nhãn Lặp lại / Dạy bù / Đã kết thúc.
- Nút "Task mới"; bấm một dòng thì mở form sửa trên Lịch.

### Form task (`TaskModal.tsx`)
- Chọn theo bậc Danh mục › Mục › Lớp (`TaxonomyPicker`); chọn lớp rồi mới hiện hình thức lớp.
- Ngày, giờ (bước 15 phút), lặp lại, đánh số buổi, tiền, ghi chú, xem trước thẻ và danh sách buổi của lớp.

## 5. Quy tắc nghiệp vụ không được làm sai

- Thu nhập **tính từ lịch**, không lưu trùng. Thứ tự đơn giá: tiền riêng của buổi › Lớp › Mục.
- Số buổi tính **theo lớp**, không theo từng dòng dữ liệu (`domain/classSessions.ts`).
- Buổi bù thay một buổi: buổi gốc chỉ bị bỏ **khi buổi bù lưu thành công**.
- Nghỉ có 2 loại: **dời lịch** (mất số, khoá dài thêm một buổi) và **GV khác dạy** (giữ số).
- Trùng giờ luôn chặn (buổi Nghỉ không chiếm giờ). Cùng lớp cùng ngày khác giờ thì cảnh báo, cho giữ cả hai.
- Sửa/xoá buổi lặp phải hỏi phạm vi: chỉ buổi này / từ buổi này / đến ngày / cả chuỗi. Xoá hoàn tác được.
- Mục đã có lịch sử tiền không được làm mất dữ liệu các tháng trước.

## 6. Ràng buộc kỹ thuật

- React 19, Vite 8, Tailwind 4, Zustand, Supabase. Logic thuần để ở `packages/core` (không import React),
  giao diện ở `apps/web`.
- Mọi bảng giữ RLS `auth.uid() = user_id`.
- Giao diện chạy được sáng/tối và trên điện thoại (từ 390px). Chữ tiếng Việt.
- Không thêm dịch vụ trả phí, khoá API hay nhà cung cấp mới.
- Kiểm tra trước khi báo xong:
  - `npm run build`
  - Trong `apps/web`: `npx tsc -p tsconfig.app.json --noEmit` (lệnh `tsc --noEmit` trần không kiểm tra gì)
  - ESLint và Vitest
- **Không tự `git push`**: đẩy lên `main` là web thật được cập nhật ngay (Cloudflare). Hỏi trước.
- Đang có thay đổi màn đăng nhập (`apps/web/src/auth/`, `styles/index.css`) chưa commit. Không hoàn tác chúng.
- Migration mới phải được chủ dự án chạy trên Supabase trước khi deploy code dùng nó.

## 7. Tiêu chí nghiệm thu

- [ ] Bố cục mới của Mục & Đơn Giá và trang Công việc được chủ dự án duyệt.
- [ ] Nhìn vào một buổi là biết ngay nó là LEC, Dạy thay, Dạy bù hay Judge.
- [ ] Hình thức còn nguyên sau khi tải lại trang, sửa theo phạm vi và sao chép lịch.
- [ ] Bảng công và CSV lọc, cộng tổng được theo từng hình thức.
- [ ] Các chức năng ở mục 4 và quy tắc ở mục 5 vẫn đúng; build, kiểm tra kiểu, lint, test đều đạt.
