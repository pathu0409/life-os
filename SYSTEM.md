# Life OS — Tài liệu hệ thống

> Bản duy nhất. Thay thế `ARCHITECTURE.md` và `FEATURES.md` (đã gộp vào đây và xoá).
> Ứng dụng lịch + công việc có lương + sổ thu chi, cho người làm nhiều nghề cùng lúc.
> Cập nhật: 2026-09-17

---

## 1. Hệ thống này giải quyết gì

Ba câu hỏi, một lần nhập liệu:

| Câu hỏi | Trả lời ở |
|---|---|
| Tuần này tôi làm gì, mấy giờ? | Trang **Lịch** |
| Tôi kiếm được bao nhiêu? | Tự tính từ chính cái lịch đó |
| Tiền về chưa, tiêu hết bao nhiêu? | Trang **Thu chi** |
| Buổi vừa dạy còn nợ nhận xét/chấm bài gì? | Trang **Việc buổi** |

**Nguyên tắc xuyên suốt: thu nhập được TÍNH từ lịch, không lưu trùng.** Sửa lịch thì tiền tự đổi theo. Chỉ chi tiêu và dòng "đã chốt lương" mới là dữ liệu thật trong sổ.

Năm trang chính: **Lịch** · **Việc buổi** · **Bài tập** · **Thu chi** · **Hồ sơ**; thêm trang **Phân tích** mở từ Lịch.

---

## 2. Kiến trúc

### 2.1 Công nghệ

| Lớp | Công nghệ | Ghi chú |
|---|---|---|
| Ngôn ngữ | TypeScript 5.7 | `strict`, không `any` ở domain |
| UI | React 19 | function component + hooks |
| Build | Vite 8 | `tsc -b && vite build` |
| CSS | Tailwind v4 | qua `@tailwindcss/vite`, `@source` quét cả monorepo, dark mode |
| State | Zustand 5 | store-factory nhận `client` (dependency injection) |
| Kéo-thả | @dnd-kit/core 6 | pointer sensor, nested draggable cho resize |
| Biểu đồ | Chart.js 4 + react-chartjs-2 | đăng ký tập trung ở `lib/chartSetup.ts` |
| Xuất ảnh | html-to-image | `lib/captureImage.ts` |
| Backend | Supabase (Postgres + Auth + Realtime + Storage) | RLS `auth.uid() = user_id` mọi bảng |
| Test | Vitest 3 | 254 test — domain thuần + store chạy trên một Supabase giả trong bộ nhớ |
| Lint | ESLint 9 flat config | + `react-hooks`, `react-refresh` |
| Đóng gói | npm workspaces | `apps/*`, `packages/*` |

**Cố ý không dùng**: server riêng, ORM, thư viện date (tự viết `dateUtils`), thư viện tiền tệ (`Intl.NumberFormat('vi-VN')`), thư viện date-picker / color-picker (tự viết, xem §5.5).

### 2.2 Phân tầng

```
UI (apps/web)  →  store (zustand)  →  api (supabase)  →  Postgres
                        ↓
                  domain (hàm thuần)
```

- `packages/core` **không import React** → toàn bộ logic lặp/tiền test được bằng Vitest, không cần DOM, và tái dùng được cho app mobile.
- Mọi hàm **quyết định** (lặp lại, trùng giờ, tính tiền) nằm ở `domain/`, để bản xem trước trên UI và bản ghi thật trong store **dùng chung một hàm** — không thể lệch nhau.
- Store là factory `createTaskStore(client)` → thay client giả khi test.

### 2.3 Cây thư mục

```
Life_OS/
├── package.json · eslint.config.js · .env.example · SYSTEM.md
│
├── packages/core/src/            # LOGIC + TRUY CẬP DỮ LIỆU (không React)
│   ├── index.ts                  # barrel export duy nhất
│   ├── types/index.ts            # toàn bộ kiểu miền
│   ├── domain/                   # hàm thuần, có test
│   │   dateUtils · recurrence · overlap · classSessions · earnings
│   │   finance · analytics · colorPresets · csv   (+ __tests__/)
│   ├── api/                      # Supabase, đổi snake_case ↔ camelCase
│   │   supabaseClient · auth · tasks · categories · jobs
│   │   transactions · templates · storage
│   └── store/                    # Zustand factory
│       auth · task · category · job · transaction · template
│
├── apps/web/src/
│   ├── auth/                     # LoginPage, ForgotPassword, ResetPassword
│   ├── components/
│   │   ├── AppShell.tsx          # điều hướng calendar | finance | profile
│   │   ├── calendar/             # Week/Day/MonthCalendar, TaskCard, ImmersiveBar,
│   │   │                         #   useCalendarDrag, useFitHourHeight, Toolbar…
│   │   ├── tasks/                # TaskModal, TaxonomyPicker, RecurrenceEditor,
│   │   │                         #   EditScope/DeleteChoice/DragConfirm, CoursePanel
│   │   ├── categories/ jobs/     # quản lý & lọc 3 cấp phân loại
│   │   ├── finance/              # FinancePage, SummaryCards, CashFlowChart,
│   │   │                         #   BudgetPanel, SettleModal, TransactionList
│   │   ├── schedule/             # sao chép lịch, mẫu lịch trình, nghỉ lễ
│   │   ├── analytics/ onboarding/ profile/ layout/
│   │   └── ui/                   # Modal, Toast, BusyShield, DateField,
│   │                             #   ColorSwatchPicker, SpectrumPicker, Skeleton…
│   ├── lib/                      # chỉ dùng ở web
│   │   stores · taskPresentation · money · payModels · categoryColor
│   │   dragTime · calendarLanes · timeOptions · colorConvert · captureImage
│   │   actionLock · useOverlayHost · useImmersiveMode · useKeyboardShortcuts
│   │   useCopyModifier · theme · toastStore · notifications · chartSetup
│   └── styles/index.css
│
└── supabase/migrations/          # 0001 → 0011, chạy tuần tự, idempotent
```

---

## 3. Thực thể & mô hình dữ liệu

### 3.1 Từ vựng

| Từ | Nghĩa | Bảng |
|---|---|---|
| **Task** | Một mục trên lịch — thứ bạn thêm, kéo, xoá | `tasks` |
| **Danh mục** | Cấp 1: Công việc, Cá nhân, Giải trí | `categories` |
| **Mục** | Cấp 2: MindX, VAS, Gym | `jobs` |
| **Mục con** | Cấp 3: Lớp A, Ngực + tay sau | `job_activities` |
| **Buổi** | Một task có lương, trong ngữ cảnh tính tiền | — |

"Công việc" chỉ còn nghĩa **việc ăn lương**, không dùng làm từ chung cho task.

### 3.2 Phân cấp ba tầng — dùng chung cho mọi loại việc

```
Danh mục      →   Mục           →   Mục con
(bắt buộc)        (tuỳ chọn)        (tuỳ chọn)

Công việc     →   MindX         →   Lớp A, Lớp B
              →   VAS           →   Lớp 6A1
              →   Công ty A
Cá nhân       →   Gym           →   Ngực+tay sau, Chân+bụng
Giải trí      →   Xem phim
```

- **Cấp 2 là nơi khai tiền** — mỗi Mục có một `pay_model` và đơn giá. Mục không sinh thu nhập (Gym) đặt `'none'`.
- **Cấp 3 để đè** — lớp B trả cao hơn thì đặt đơn giá riêng ở lớp B, khỏi tạo Mục mới.
- Một cấu trúc cho cả việc kiếm tiền lẫn việc cá nhân — không có hai hệ phân loại song song.

⚠️ Đọc code: bảng cấp 2 vẫn tên `jobs`, kiểu vẫn `Job`. Nhưng **một `Job` không nhất thiết có lương**.

### 3.3 Quan hệ

```
auth.users
   └── profiles            (avatar, tên hiển thị, tuỳ chọn)
   └── categories          (cấp 1: màu, mục tiêu giờ/tuần)
   └── jobs                (cấp 2: cách tính tiền, đơn giá, % dạy bù,
   │                        khoảng tháng hưởng lương)
   │      └── job_activities  (cấp 3: đè đơn giá & số tiết)
   └── tasks               (buổi trên lịch, trỏ tới cả ba cấp)
   └── transactions        (sổ thu chi + dòng chốt lương)
   └── schedule_templates  (mẫu lịch trình tái sử dụng)
```

### 3.4 `tasks` — các cột đáng chú ý

| Nhóm | Cột | Ý nghĩa |
|---|---|---|
| Cơ bản | `title, date, start_time, end_time, notes` | |
| Phân loại | `category_id` + `job_id` + `activity_id` | chỉ `category_id` bắt buộc; có `activity_id` thì phải có `job_id` |
| Lặp lại | `is_recurring, recurrence_freq, recurrence_weekdays[], recurrence_interval, recurrence_end_date` | `weekly` theo thứ tuỳ chọn, `daily` mỗi N ngày |
| Đếm buổi | `recurrence_count, session_start_number` | `recurrence_count` = **kế hoạch** của hàng (không bao giờ bị sửa ngầm); `session_start_number` = neo số cho hàng. Số hiển thị "Buổi x/N" tính **theo lớp** (§4.4), không theo hàng |
| Ngoại lệ | `excluded_dates[]` | ngày bị bỏ khỏi chuỗi — **không hiện trên lịch** |
| Trạng thái | `done_dates[], cancelled_dates[]` | buổi nghỉ **vẫn hiện** trên lịch nhưng 0đ |
| Tiền | `period_count, earning_override` | đè số tiết / đè số tiền riêng buổi này |
| Khác | `is_makeup, detached_from_id` | buổi dạy bù; truy vết buổi tách khỏi chuỗi nào |

### 3.5 `transactions` — một bảng, ba vai trò

| Vai trò | Dấu hiệu |
|---|---|
| Chi tiêu | `kind='expense'` |
| Thu nhập khác | `kind='income'`, `period_start` NULL |
| Chốt lương một kỳ | `kind='income'` + `job_id` + `period_start/end`, `is_received` đánh dấu đã nhận |

Bảo mật: RLS `for all using (auth.uid() = user_id)` trên mọi bảng. Realtime bật cho `tasks`, `categories`, `jobs`, `job_activities`, `transactions`. Không có server trung gian — trình duyệt nói thẳng với Supabase.

---

## 4. Đã làm được

### 4.1 Lịch
- Ba chế độ **Tuần / Ngày / Tháng** (Ngày tự bật trên điện thoại), lựa chọn được nhớ.
- Lưới đủ 24 giờ, mặc định cuộn tới 6h, nút **"Hiện 00h–06h"** cho ca đêm.
- **Toàn màn hình (`Z`)**: chiều cao mỗi giờ tự co để 24 giờ hiện cùng lúc, không thanh cuộn. Sàn 22px/giờ. Thẻ quá nhỏ tự bỏ dòng giờ và tay nắm kéo-giãn, giữ lại tên.
- **Chép ảnh / Lưu ảnh** lịch ra PNG 2× (trần rộng 3000px), nút bấm bị loại khỏi ảnh, dòng ngày tháng giữ lại.
- Chế độ **Tháng**: mỗi ô hiện tối đa 3 việc + tổng giờ + tiền dự kiến của ngày; thanh tổng kết cuối lưới. Trên điện thoại thu về dãy chấm màu.
- Tìm kiếm, **lọc dạng cây 2 tầng** (tắt Danh mục thì mọi Mục bên dưới biến mất).
- **Realtime** giữa các thiết bị; skeleton khi tải; toast phản hồi mọi thao tác.

### 4.2 Tạo & sửa task
- **Form toàn màn hình, ba cột** (`max-w-6xl`, cao cố định 90vh từ `md` trở lên): *Nội dung* (phân cấp, tên, tiền, ghi chú) · *Thời gian* (ngày, giờ, lặp lại, đánh số) · *Lớp & buổi* (thẻ xem trước đúng như trên lịch + danh sách buổi của lớp). Từ `lg` (≥1024 CSS px) ba cột **cuộn riêng**; từ `md` (≥768 — laptop 1366px ở tỉ lệ 150% chỉ còn ~910 CSS px) là hai cột, hai cột sau gộp chung một vùng cuộn; dưới `md` xếp dọc, cuộn chung. Header lặp lại ngày–giờ–quy tắc lặp; cảnh báo trùng lịch (kèm "Gộp làm buổi bù" / "Vẫn giữ 2 buổi") nằm **ở footer cạnh nút Lưu**, không chìm dưới đáy một cột đang cuộn chỗ khác.
- Bộ chọn phân cấp **Danh mục → Mục → Mục con** (`TaxonomyPicker`) là **ba thẻ bước xếp dọc**: mỗi thẻ một dòng ghi rõ tầng, giá trị đang chọn (chấm màu + dấu ✓) và nút *Chọn / Đổi*; **mỗi lúc chỉ một thẻ mở lưới chip**, chọn xong một tầng tự mở tầng kế, chọn Mục con hay "— Không chọn —" thì khép hết. Lưới chip cuộn, tự mở tới chip đang chọn, **quá 8 chip thì có ô tìm** (Enter trong ô tìm không gửi form). Chip lớp hiện **tiến độ "Buổi 9/14" kèm thanh tiến độ**; **lớp đã đủ buổi gom vào nhóm *Hoàn tất*, ẩn mặc định**, bấm để hiển thị (tìm kiếm vẫn ra, lớp đang chọn mà đã hoàn tất thì nhóm tự mở). Quản lý mục cũng ẩn lớp hoàn tất mặc định; trang Bài tập xếp chúng vào nhóm *✓ Hoàn tất* cuối danh sách. Mở lại task cũ thì mọi thẻ đóng; task mới mở ở tầng đầu chưa chọn.
- **Sửa buổi thuộc chuỗi**: ô ngày là **ngày của buổi đang sửa** (không phải ngày neo chuỗi, người dùng không cần biết), có dòng ghi rõ "Đang sửa buổi T2 14/09 của chuỗi". Đổi ngày = dời buổi này; tập thứ trong tuần **dịch theo** (T2+T4 → T3+T5) chứ không bị thay bằng một thứ duy nhất. Store nhận đúng quy ước này cho mọi phạm vi (§4.4).
- **"Chuyển sang ngày khác (dạy bù)"** mở form với buổi bù đã điền sẵn lớp, `is_makeup`, `detached_from_id`; buổi gốc **chỉ bị bỏ khi buổi bù được lưu** (`SaveOptions.replaces` — form và store kiểm tra trùng/đánh số như thể buổi gốc đã không còn, rồi mới loại nó sau khi ghi thành công). Đóng form thì lịch giữ nguyên, không có trạng thái nửa chừng cần hoàn tác.
- Danh sách buổi của lớp (§4.4) trong form: **tự cuộn tới buổi đang tạo**, ngăn theo tháng (tiêu đề dính), quá 8 buổi thì có bộ lọc *Tất cả / Sắp tới / Dư*.
- **Mục chính là tên task**: chọn Mục/Mục con xong thì ô tên thu lại thành một dòng chỉ đọc, mở lại bằng **"Đặt tên khác"** cho buổi cần tên riêng. Không có Mục thì ô tên hiện như cũ và bắt buộc. Tên còn đúng bằng tên Mục/Mục con cũ thì **đổi theo khi đổi lớp** — trước đây sửa task từ "Cơ sở dữ liệu" sang "Cấu trúc dữ liệu" giữ tên cũ, thẻ lịch hiện cả hai. Hàng đã lưu lỗi này được sửa khi mở lại form, và thẻ lịch bỏ qua tên trùng tên một lớp khác cùng Mục.
- Giờ trong form, gợi ý khi rê chuột và bấm đúp vào ô lịch đều theo bước 15 phút (không còn công tắc 15/30 phút).
- Khung lặp lại có **dòng xem trước ngày thật** ("T2 07/09 · T2 14/09 · …") ngay dưới câu mô tả quy tắc.
- **Hai lớp kiểm tra trùng, chung một hàm `findConflict`** cho mọi đường ghi (form, kéo-thả, sửa theo phạm vi, sao chép ngày/tuần, mẫu lịch trình) và cả bóng xem trước khi kéo:
  - **Trùng giờ** (`collision`) — tính cả buổi do chuỗi lặp sinh ra. Luôn chặn. **Buổi đã đánh *Nghỉ* không chiếm giờ** (cả hai phía): tuần nghỉ Tết vẫn xếp được chuyến đi đè lên các buổi đã nghỉ, và một buổi nghỉ không chặn ca Grab thay vào. Hai thẻ chung giờ được vẽ **cạnh nhau theo làn** (`lib/calendarLanes.ts`) thay vì đè lên nhau.
  - **Cùng lớp, cùng ngày, khác giờ** (`same-class`) — cùng Mục/Mục con đã có buổi hôm đó (ít nhất một bên là chuỗi lặp; hai buổi lẻ cùng lớp trong ngày — ca Grab thứ hai — thì để yên). Buổi đã đánh *Nghỉ* hoặc đã tách khỏi chuỗi **không tính là có buổi**, nên buổi bù cùng ngày khác giờ của một buổi Nghỉ là hợp lệ. Chặn, nhưng cho phép **"Vẫn giữ 2 buổi"** (ôn thi, học dồn) — `SaveOptions.allowSameClass`; không bao giờ bỏ qua được trùng giờ.
- **Gộp làm buổi bù khi trùng với chính chuỗi lặp cùng lớp** (cả hai kiểu trùng trên): nếu buổi mới (không lặp) đụng một buổi thuộc chuỗi lặp có **cùng Mục/Mục con**, cảnh báo hiện thêm nút **"Gộp làm buổi bù"**. Bấm vào: buổi gốc trong chuỗi bị tách ra khỏi chuỗi (như "chỉ sửa buổi này"), task lưu thành buổi dạy bù độc lập (`is_makeup`, `detached_from_id` trỏ về chuỗi; **task đang sửa thì ghi đè tại chỗ**, không tạo bản sao) — rồi chuỗi được **cắt bằng ngày kết thúc** đúng chỗ kế hoạch của lớp chấm dứt (không giống buổi *Nghỉ* thường, vốn cố ý kéo dài chuỗi thêm vì chưa có buổi thay thế). `recurrence_count` giữ nguyên nên nhãn "x/14" và kế hoạch không đổi. Chỉ cắt chính chuỗi đó; buổi lẻ dư của lớp (nếu có) được form liệt kê cho người dùng quyết. Đụng việc khác Mục con thì chỉ chặn, không gợi ý gộp.
- **Ô số nguyên (số buổi, cách N ngày, bắt đầu từ buổi) là `NumberField`**: giữ nguyên chữ đang gõ khi ô còn focus, chỉ kẹp min/max lúc rời ô; Enter chốt số chứ không gửi form. Ô số kiểu "kẹp từng phím" khiến xoá trắng để gõ số mới bị ép về 1 rồi gõ "4" thành "14".
- **Dòng xem trước tiền** cập nhật trực tiếp khi đổi giờ hoặc đổi lớp.
- **Ô ngày tự viết** (§5.4): ba ô `dd / mm / yyyy` chặn giá trị sai ngay lúc gõ, kèm lịch tháng tiếng Việt.

- **Hình thức lớp (`ClassKindPicker`)**: khi form đã chọn một lớp (Mục con) hiện ba thẻ **LEC** (khóa nhiều buổi: lặp tuần, đánh số, ô "Khóa gồm N buổi") · **Supply** (dạy thay 1 buổi: không lặp) · **Bù** (dạy bù, chọn buổi được thay — dùng lại `replaces`). Chỉ là bộ điền sẵn cờ có sẵn (`isRecurring`, `recurrenceCount`, `isMakeup`), không thêm cột; Supply không để lại dấu trên hàng đã lưu.
- **Sửa buổi có đánh số**: form hiện "Đang sửa Buổi N" và ô "Ép số buổi" mở sẵn đúng số buổi đầu của hàng thay vì bắt gõ lại.
- **Buổi nghỉ có nút "Hoàn lại"** hiển thị sẵn (thẻ lịch, bảng khoá học) — trả buổi về như chưa nghỉ.
- **Lớp đã hoàn tất** ẩn mặc định ở Việc buổi (trừ việc còn thiếu) và ở bộ chọn lớp của trang Lớp học, có nút hiện lại.

### 4.3 Trạng thái buổi
Rê chuột vào thẻ → hai nút một chạm:

| Nút | Nghĩa | Tính tiền |
|---|---|---|
| ✓ | **Đã xong** | vào cột *Đã dạy* |
| ✕ | **Nghỉ** | **0đ**, vẫn giữ trên lịch (gạch ngang) |
| — | **Sắp tới** (mặc định) | chỉ vào *Dự kiến* |

**Tự hoàn thành theo giờ**: buổi chưa đánh dấu mà giờ kết thúc đã qua thì được coi là **Đã xong** (`occurrenceStatus`; app bật bằng `setAutoComplete` ở `main.tsx`, mặc định tắt để test thuần không phụ thuộc đồng hồ). Không diễn ra thì bấm ✓ lần nữa (đổi thành **Nghỉ**). Các lệnh ghi mang trạng thái sang hàng khác dùng `storedOccurrenceStatus` — nếu không, buổi đã qua kéo sang ngày mai sẽ tự "đã xong".

Buổi *Nghỉ* khác buổi bị **xoá**: nó còn trên lịch để tra lại lịch sử, và **không tiêu một suất** — khoá 14 buổi nghỉ 1 buổi thì chạy dài thêm một tuần.

**Xoá một buổi của khoá đã lên kế hoạch** (chuỗi "đủ N buổi") hỏi ba cách (`deleteOccurrenceInClass`, `ClassDeleteMode`):

| Lựa chọn | Ví dụ xoá buổi 5/14 | Cơ chế |
|---|---|---|
| **Dồn buổi** (`shift`) | buổi sau thành 5, khoá kéo dài 1 buổi, vẫn 14 | thêm vào `excluded_dates` (như trước) |
| **Giữ số buổi sau** (`keep-numbers`) | buổi sau vẫn là 6, kết thúc đúng ngày cũ | cắt chuỗi ở X−1, chuỗi nối tiếp từ buổi kế với `session_start_number` = số cũ của nó |
| **Xoá hẳn khỏi kế hoạch** (`shrink-plan`) | kế hoạch còn 13, đánh số lại, kết thúc đúng ngày cũ | `excluded_dates` + `recurrence_count − 1`; các hàng cùng lớp neo số sau điểm xoá lùi 1 |

Cả ba hoàn tác được; hoàn tác `keep-numbers` xoá luôn hàng nối tiếp nó tạo ra (`restoreTasks(…, removeIds)`).

### 4.4 Lặp lại & phạm vi sửa
- **Hàng tuần** vào các thứ tuỳ chọn (T2+T4+T6), hoặc **mỗi N ngày**.
- Kết thúc theo **không giới hạn** · **đủ N buổi** · **đến ngày** (trong form loại trừ nhau; dữ liệu thì một chuỗi "đủ N buổi" **có thể mang thêm ngày kết thúc** — đó là cách lưu "bỏ buổi dư"/"xoá từ buổi này trở đi", form hiện dải vàng "Đang dừng sớm" kèm nút gỡ).
- **Đánh số buổi** tuỳ chọn, số bắt đầu đặt được → dạy thay từ buổi 5 thì đánh đúng 5.

**Số buổi tính theo lớp, không theo hàng** (`domain/classSessions.ts`). Một lớp (Mục con) có thể nằm trên nhiều hàng: chuỗi gốc, buổi bù chen giữa, chuỗi nối tiếp sau khi sửa phạm vi. `buildClassTimeline` gom mọi buổi của lớp theo thứ tự ngày–giờ rồi phát số liên tục: buổi bù chen giữa buổi 5 và 6 thành buổi 6, các buổi sau đẩy lên; buổi *Nghỉ* không nhận số; hàng có `session_start_number` **neo lại** bộ đếm nhưng chỉ tiến, không lùi. **Kế hoạch** của lớp = số cuối cùng mà một hàng có `recurrence_count` nhắm tới (số đầu của hàng + N − 1); buổi vượt kế hoạch là **buổi dư** (huy hiệu vàng trên thẻ lịch, dòng vàng trong form và bảng khoá học). Tạo buổi mới cho lớp: form hiện **danh sách buổi của lớp** với buổi mới đặt đúng chỗ ("sẽ là Buổi 6/14"), báo số gõ tay phải lớn hơn buổi ngay trước (store cũng chặn với hàng mới — `session-number`), liệt kê buổi dư và cho tích để bỏ ngay khi lưu (`SaveOptions.dropSessions`). Bỏ buổi dư = xoá buổi lẻ hoặc **cắt chuỗi bằng ngày kết thúc** — `recurrence_count` giữ nguyên nên kế hoạch không đổi.

Sửa một buổi thuộc chuỗi (qua form **hoặc** kéo-thả) đều hỏi phạm vi. Quy ước chung của `saveWithScope`: `occurrenceDate` = ngày buổi đang sửa, `input.date` = **ngày mới của chính buổi đó** — không caller nào phải biết ngày neo; store tự dịch neo, tập thứ (nếu caller để nguyên) và **mọi danh sách theo ngày** (`excluded/done/cancelled_dates`) đi cùng một khoảng, vì kết quả buổi thuộc về buổi chứ không thuộc về ngày lịch:

| Lựa chọn | Cơ chế |
|---|---|
| **Chỉ buổi ngày X** | Thêm X vào `excluded_dates` (và xoá trạng thái của X khỏi chuỗi), tạo buổi độc lập mang giá trị mới (`detached_from_id` trỏ về chuỗi) — chỉ mang **trạng thái của chính buổi X** và đúng **số theo lớp** nó đang có |
| **Buổi này và các buổi sau** | Chuỗi gốc kết thúc ở X−1 (giữ trạng thái trước X), chuỗi mới bắt đầu tại **ngày mới của buổi X**, trạng thái từ X trở đi dịch theo. Chuỗi mới nhận `session_start_number` = số theo lớp tại X và `recurrence_count` = phần còn thiếu để lớp vẫn kết thúc ở số kế hoạch (tính cả buổi bù chen trước X) |
| **…đến ngày Y** | Như trên nhưng chuỗi mới dừng ở Y, sinh chuỗi thứ ba từ Y+1 **quay lại giá trị gốc** (không dịch ngày) — cũng được neo số và cấp phần còn thiếu; nếu kế hoạch đã đủ thì không sinh |
| **Toàn bộ chuỗi** | Cập nhật hàng gốc với neo dịch theo buổi: buổi 3/8 dời sang 5/8 thì cả khoá từ thứ Hai sang thứ Tư, các buổi đã dạy vẫn "đã dạy" trên ngày mới của chúng. Bỏ tích "lặp lại" thì chuỗi gói lại thành một buổi — buổi đang xem |

Đây là mô hình EXDATE/detached-instance của iCalendar: mọi đường **đọc** (`occursOnDate`, kiểm tra trùng, phân tích, xuất CSV) không cần biết gì về ngoại lệ — chúng chỉ thấy các hàng task bình thường. Riêng **số buổi** là ngoại lệ có chủ đích: nó được tính một lần cho cả lớp (`buildClassNumbering`, memo theo danh sách task trong `CalendarView`) rồi tra theo hàng + ngày; `sessionLabel` của hàng chỉ còn dùng cho task **không thuộc Mục nào**.

### 4.5 Kéo-thả
Đổi giờ/ngày snap 15 phút · kéo mép dưới đổi thời lượng · **Alt/Ctrl để nhân bản** · bóng xem trước báo trùng **ngay trong lúc kéo** · kéo chuỗi "T2+T4" sang thứ Ba thì tự thành "T3+T5" (dịch cả tập thứ).

### 4.6 Công cụ lịch trình (`C`)
**Sao chép ngày/tuần** (tự bỏ qua slot trùng, báo lại đã tạo X bỏ qua Y) · **Mẫu lịch trình** đặt tên rồi dán lên tuần bất kỳ · **Nghỉ lễ hàng loạt** theo khoảng ngày (gom theo Mục, bỏ tích được, mỗi Mục chỉ tốn một lần ghi dù nghỉ 20 buổi, giới hạn 366 ngày).

### 4.7 Sáu kiểu tính lương (`J`)

| Kiểu | Công thức | Dùng cho |
|---|---|---|
| Không lương | luôn 0đ | Gym, Xem phim |
| Theo giờ | thời lượng ÷ 60 × đơn giá | MindX 80k/giờ |
| Theo tiết | số tiết × đơn giá | VAS tiết 45p, 120k/tiết |
| Khoán buổi | đơn giá cố định | 300k/buổi |
| Linh động | nhập tay từng buổi | ca Grab |
| Lương tháng | lương ÷ số ngày trong tháng, cộng mỗi ngày | IT 20tr/tháng |

- **Ưu tiên đơn giá**: tiền riêng của buổi → Mục con → Mục.
- **Số tiết** gợi ý = thời lượng ÷ độ dài tiết (tròn 0,5), đè được ở cấp Mục con và từng buổi.
- **Dạy bù ăn %**: buổi đánh dấu *Bù* nhân đơn giá với tỉ lệ khai ở Mục. Để trống = 100%.
- **Lương tháng** không phụ thuộc lịch: buổi trên lịch tính 0đ, tiền cộng ở mức tháng và chia đều cho các ngày → xem tuần thấy phần của tuần, xem tháng đúng bằng số lương. Có khoảng "hưởng lương từ tháng — đến tháng".
- Mục cũ **lưu trữ (archive)** thay vì xoá — dữ liệu tiền các tháng trước còn nguyên.

### 4.8 Bảng Khoá học
Bấm task lặp **hoặc bất kỳ buổi nào của một Mục** → **"Xem danh sách buổi"**: **cả lớp** trong một màn hình — gom mọi hàng của lớp (chuỗi, buổi bù, chuỗi nối tiếp) theo dòng thời gian của lớp, tiến độ so với kế hoạch, tiền đã kiếm (tính theo từng hàng), đánh dấu hàng loạt (một khoá thao tác cho cả lớp, vì khoá thao tác *bỏ* chứ không xếp hàng lệnh đến sau). **Chấm vàng** đánh dấu buổi đã qua mà chưa ghi trạng thái — đúng chỗ khiến *Dự kiến* và *Đã dạy* lệch nhau — kèm nút bắt kịp cả khoá bằng một lần bấm. **Dòng vàng "dư"** là buổi vượt kế hoạch, có nút bỏ cả loạt.

### 4.9 Thu chi (`F`) — kỳ Tuần/Tháng/Quý/Năm
Sáu thẻ: **Dự kiến từ lịch · Đã dạy · Chờ nhận · Đã nhận · Chi tiêu · Còn lại**.

Ba loại "thu nhập", **không cái nào cộng với cái nào**:
- *Dự kiến* = lịch đáng bao nhiêu
- *Đã dạy* = phần thực sự xảy ra → khoảng cách với Dự kiến là **buổi nghỉ + buổi chưa đánh dấu**
- *Đã nhận* = tiền trong túi → khoảng cách với Đã dạy là **tiền còn bị nợ**

Còn có: **chip so sánh kỳ trước** (chi tiêu thì đảo màu; kỳ trước bằng 0 thì hiện số tiền chứ không hiện %) · **ngân sách tháng theo nhóm chi** (xanh → vàng từ 80% → đỏ khi vượt; để trống = không giới hạn) · **biểu đồ dòng tiền Thu/Chi theo ngày** · sổ giao dịch 9 nhóm chi · **chốt lương** gợi ý theo số *đã dạy* chứ không phải *dự kiến* · cảnh báo vàng khi có buổi chưa tính được tiền.

### 4.10 Phân tích (`A`)
Một trang riêng (`AnalyticsPage`, mở từ nút Phân tích ở thanh dọc hoặc phím `A`; nút mũi tên về lịch), không còn là hộp thoại — các biểu đồ có cả chiều ngang trang.
KPI thời lượng + KPI tiền · **phân bổ theo Danh mục** (task không thuộc Mục nào gom vào cột xám để tổng vẫn đúng 100%) · việc làm nhiều nhất · xu hướng · so kỳ trước · **xuất CSV** đủ cột.

Trước đây chỗ này có thêm gạt *Danh mục | Mục*. Đã bỏ: mức "Mục" đứng cạnh "Top task tốn thời gian nhất" là **cùng một con số kể hai lần** — các lớp trong danh sách cộng lại đúng bằng tổng của mục. Giữ một mức gộp (Danh mục) và một mức chi tiết (từng lớp) là đủ.

### 4.11 Việc buổi — checklist theo lớp
Mỗi **mục con** khai báo việc phải làm sau mỗi buổi (Nhận xét LMS, nhận xét Zalo, chấm bài tập…); mỗi **buổi** tick riêng, lưu theo ngày trong `tasks.checklist_done`.

Ba chỗ dùng, cùng một nguồn `buildChecklistQueue`:
- **Trang Việc buổi** — tab *Việc cần làm* (gom Cần làm / Sắp tới / Đã xong, lọc theo lớp và khoảng thời gian, nút "Xong hết" ghi một lần cho cả buổi) và tab *Thiết lập theo lớp* (sửa danh sách, có nút chép sang mọi lớp khác của cùng mục — hỏi lại hai lần vì ghi đè không hoàn tác được).
- **Widget cột trái trang Lịch** — chỉ tuần đang xem, bật/tắt bằng nút trên thanh công cụ.
- **Ô xem chi tiết buổi** và chip `☑ n/m` trên thẻ lịch.

Tick lưu theo **ngày + tên việc**: dời cả chuỗi sang tuần khác sẽ mất tick cũ, đổi tên một việc sẽ bỏ các tick theo tên cũ. Cả hai đều fail về phía *chưa làm* — tick lại mất một giây, còn báo nhầm đã làm thì đúng thứ cần tránh.

### 4.12 Tài khoản & trải nghiệm
Đăng ký/đăng nhập email · quên mật khẩu · hồ sơ (avatar, tên) · tuỳ chọn sáng/tối, giờ bắt đầu ngày, đầu tuần T2/CN, thông báo · modal chào mừng.

**Phím tắt**: `N` thêm · `T` hôm nay · `M` tuần/tháng · `Z` toàn màn hình · `←→` đổi tuần · `/` tìm · `C` công cụ lịch · `A` phân tích · `F` thu chi · `J` mục & đơn giá · `Alt`+kéo nhân bản · `?` bảng phím tắt · `Esc` đóng.

**Hoàn tác khi xoá**: mọi kiểu xoá đều hoàn tác được trong 8 giây, phục hồi **đúng ID cũ** nên buổi bù/buổi đã tách vẫn còn liên kết với chuỗi gốc.

Dark mode toàn bộ · responsive xuống 390px · trạng thái rỗng có hướng dẫn.

---

### 4.13 Bài tập về nhà

- Mỗi lớp (`job_activities`) có một cột jsonb `homework` (migration `0011`): danh sách học sinh `{id, name}`, `count` (số bài lớn nhất, 1–60), `skipped` (số bị bỏ trống — bài 4 của "1-3, 5-6"), `doubles` (những bài gồm 2 phần, mỗi phần chấm riêng) và `marks[studentId]["3"]` / `["3.2"]` cho phần 1 / phần 2. Bốn trạng thái: **Chưa nộp** (mặc định, không lưu), **Đã nộp** (nộp rồi, chưa chấm), **Đã chấm**, **Chưa nộp lại**. Logic thuần ở `domain/homework.ts`.
- Trang **Bài tập** chọn lớp rồi có hai tab, cùng một bản ghi `homework`, lưu ngay sau mỗi thao tác (có hàng đợi ghi):
  - **Ghi nhận** (`HomeworkPage.tsx`) — bảng học viên × bài đã giao; mỗi ô là một huy hiệu tóm tắt ("Đã nộp (1/2)", "Đã chấm (2/2)", "Chưa nộp"; `homeworkCellSummary`), bấm vào mở danh sách chọn trạng thái (`CellPicker.tsx`) — bài 2 phần có hai nhóm chọn "Bài tập 1/2" trong cùng danh sách. Phần chưa chấm không bị che sau nhãn xanh: còn một phần "Đã nộp" thì ô vẫn là "Đã nộp".
  - **Bài tập & học viên** — một trang chung, hai bảng cạnh nhau từ `xl` (xếp dọc trên màn nhỏ), học viên bên trái (nền xanh dương nhạt), bài tập bên phải (nền tím nhạt); cả hai có cột **Tiến độ** (thanh + %) và huy hiệu x/y theo trạng thái (xám/cam/xanh) trong `ProgressBadge.tsx`:
    - **Giao bài tập** (`AssignPanel.tsx`) — điền **Tổng số bài** của lớp rồi bấm **Bỏ** ở bài không cần (bỏ nhầm thì **Khôi phục**; dư ở cuối thì giảm tổng số). Dạng bảng một cột-một dòng-một bài (Bài · Số phần · Đã chấm · Bỏ/Khôi phục), chọn 1 hay 2 bài bằng radio. Bài bỏ mất cột nhưng ô đã ghi vẫn giữ; không bỏ được bài cuối cùng.
    - **Danh sách học viên** (`RosterPanel.tsx`) — dạng bảng (# · Học viên có avatar chữ cái đầu · Đã chấm · thao tác) với thanh công cụ phía trên: tìm kiếm (khi hơn 6 người), sắp xếp A→Z (theo tên gọi), Thêm học viên (nhập nhiều tên hoặc chép từ lớp khác). **Sửa** (Cập nhật/Huỷ, giữ nguyên ô đã ghi) và **Xoá** (xác nhận, báo sẽ mất bao nhiêu ô, Hoàn tác cho lần xoá gần nhất); nhập tên chỉ thêm, bỏ tên trùng không phân biệt hoa thường.
- **Bài N đi cùng buổi N:** bài chỉ mở khi lớp đã dạy tới buổi N. `HomeworkBoard` lấy số buổi đã dạy từ `classProgress(tasks, {jobId, activityId}, hôm nay).held` (cùng timeline đánh số của lịch, buổi nghỉ không tính, "dạy thay từ buổi 5" tính đúng) → `homeworkOpenUpTo(held)`; bài sau đó bị khoá (`CellPicker locked`: ô gạch nét "Chưa tới buổi", tiêu đề cột mờ + ổ khoá). Lớp chưa có buổi nào trên lịch (`scheduled = 0`) thì không khoá gì. Các số đếm (chip tổng, Đã chấm x/y, Tiến độ) chỉ tính các bài đã mở (`upTo` của `homeworkNumbers/homeworkCellCount/tallyHomework`). Ô đã ghi từ trước ở bài bị khoá vẫn hiện, mờ đi.
- **Tiến độ = % bài đã nộp tới hiện tại** (`submittedCount` = đã nộp + đã chấm, trên số ô của các bài đã mở; `percentOf`, `progressLevel`): cột cuối bảng Ghi nhận, bảng học viên/bài tập và ảnh gửi phụ huynh đều dùng. Màu theo mức: ≥80% xanh lá, ≥50% vàng, dưới 50% đỏ (`ProgressBadge.tsx`: `ProgressBar`, `RateValue`). Huy hiệu "Đã chấm x/y" ở hai bảng quản lý vẫn đếm riêng số đã chấm.
- **Chép ảnh gửi phụ huynh:** (xuất ở 4× — phóng to bằng CSS `transform` trước khi chụp chứ không dựa vào `pixelRatio`, vì SVG chứa HTML vẽ ở cỡ 1× rồi mới bị kéo giãn nên chữ mềm — và chữ lớn hơn app để chat nén ảnh vẫn nét; `captureNodeToPng(node, {pixelRatio, maxWidth})` làm tròn kích thước lên để không bị co giãn lẻ pixel) nút "Chép ảnh" / "Lưu ảnh" ở tab Ghi nhận dựng tờ `HomeworkReport.tsx` (màu sáng cố định, không nút bấm, chỉ các bài đã mở, ghi "Đã học k buổi") vào một lớp ẩn trong lúc chụp rồi dùng `lib/captureImage.ts` (cùng bộ chụp của lịch) để chép clipboard/tải PNG.
- Thiếu cột thì `api/schemaSupport.ts` bỏ field khi ghi, trang hiện băng đỏ nhắc chạy `0011`. Các chỗ sửa tên/giá lớp không gửi `homework` nên không ghi đè nó.

Lớp không giao bài: tắt công tắc "Lớp này có bài tập về nhà" ở tab Học viên & bài tập (`HomeworkBook.disabled`) — ẩn bảng chấm, không tính thống kê/gợi ý điểm cho nhận xét, mọi dữ liệu đã chấm được giữ và bật lại được.

### 4.14 Bảng công

Trang **Bảng công** (thanh điều hướng, `components/timesheet/TimesheetPage.tsx`; logic thuần `domain/timesheet.ts`): mọi buổi của **một Mục** (MindX, IT, Grab…) trong khoảng ngày tuỳ chọn.

- **Khoảng ngày**: Tuần này / Tuần trước / Tháng này / Tháng trước, hoặc tự chọn ngày bắt đầu–kết thúc; nút ◀ ▶ lùi/tiến đúng một khoảng (tháng trọn thì nhảy tháng trọn).
- **Gom theo buổi / tuần / tháng** — tuần và tháng có dòng tiêu đề kèm cộng nhóm (số buổi · giờ · tiền).
- Mỗi dòng: ngày + thứ, **Mục con** (cột ẩn/hiện được), **mốc giờ**, **số giờ**, số tiết (mục tính theo tiết), "Buổi x/N" theo lớp, trạng thái, nhãn Bù, **tiền buổi**; cuối bảng **tổng cộng**. Mục lương tháng có thêm dòng lương chia theo ngày.
- Lọc từng Mục con bằng chip mắt; buổi *Nghỉ* ẩn mặc định, bật lên thì hiện gạch ngang 0đ và **không vào tổng**.
- **Xuất CSV** (đúng cột đang hiện, có dòng cộng nhóm và tổng, BOM cho Excel), **Lưu ảnh / Chép ảnh** PNG của bảng. Ảnh được **vẽ thẳng bằng canvas** (`renderTimesheet.ts`, helper chung `lib/canvasPaint.ts` — cùng cách với ảnh bài tập) nên nét như màn hình, và **rộng đúng bằng các cột đang hiện**: ẩn cột thì ảnh co lại, khi bảng hẹp thanh tiêu đề xếp hai hàng để các cột không bị kéo giãn.
- Công tắc **Cột Mục con / Buổi (x/N) / Trạng thái** ẩn hiện từng cột; cột *Buổi* chỉ bật được khi lớp có đánh số buổi (hoặc có buổi bù) — không thì không hiện, khỏi để một dải trống.
- Dùng cùng `getTasksActiveOnDate`, `computeTaskEarning`, `buildClassNumbering` với lịch và Thu chi nên số liệu không thể lệch.

### 4.16 Nghỉ: dời lịch hay có người dạy thay

Với buổi của khóa có đếm số (có `recurrenceCount` hoặc `sessionStartNumber`, `cancelHasTwoKinds`), bấm Nghỉ trên thẻ lịch hiện hộp chọn (`CancelChoiceModal`) hai loại:

- **Dời lịch** (lễ, Tết — `cancelled`): buổi không có số, các buổi sau dồn lên, khóa dài thêm một buổi (như cũ). Đánh dấu hàng loạt theo khoảng ngày (Lịch nghỉ) vẫn là loại này.
- **Mình bận, giáo viên khác dạy** (`covered`, kiểu `OccurrenceMark`): với mình là nghỉ (0đ, không hiện trong việc/thống kê) nhưng **giữ số buổi** và vẫn tính vào kế hoạch N buổi, các buổi sau không đổi số. Lưu không cần cột mới: ngày nằm ở **cả** `cancelledDates` và `doneDates` (`isCoveredOccurrence`); ngày nằm một trong hai là cancelled/done như thường. Mọi chỗ dời/cắt chuỗi đã mang cả hai danh sách nên cờ này đi theo. Thẻ lịch hiện nhãn "GV khác"; danh sách buổi (CoursePanel/ClassSessionsPanel) có nút riêng cho hai loại.

### 4.15 Nhận xét học viên (điểm danh + AI)

> Bài tập (4.13), điểm danh và nhận xét nằm chung trang **Lớp học** (`components/class/ClassHubPage.tsx`, mục "Lớp học" trên thanh điều hướng): một ô chọn lớp, bốn tab Điểm danh · Bài tập về nhà · Nhận xét · Học viên & bài tập, dùng chung một danh sách học viên. Hai board (`HomeworkBoard`, `FeedbackBoard`) luôn được mount và chỉ bị ẩn khi đổi tab, để mỗi board giữ hàng đợi lưu riêng.

Phần nhận xét (`components/feedback/`). Chỉ cho lớp (mục con) có mã **C4K** hoặc **ROB** trong tên (`milestoneRuleFor`). Danh sách học viên dùng chung với sổ bài tập (`activity.homework.students`). Dữ liệu nằm trong cột jsonb `job_activities.feedback` (migration `0012`), cùng kiểu cột `homework`; thiếu cột thì app báo đỏ và không lưu (`probeFeedbackColumn`).

- **Loại buổi** (`feedbackSessionType`): C4K 1–9 lập trình (7 tiêu chí), 10–13 dự án (6), 14 tổng kết; ROB 1–13 robotics (4), 14 tổng kết. Bảng tiêu chí và **câu mô tả theo mức 1–5** ở `domain/feedbackRubric.ts` (bản nháp, sửa chữ ở đó là đủ).
- **Chấm điểm**: tích mức 1–5 thì ô ghi chú tự điền câu mô tả mẫu; giáo viên sửa tay thì đánh dấu `edited` và đổi điểm sẽ hỏi trước khi ghi đè. Chữ cuối cùng là thứ đưa cho AI.
- **Điểm danh** (`attendance[buổi][học viên]`): đúng giờ / trễ / vắng. Chỉ ghi khi giáo viên bấm (xem một buổi không tự đánh dấu): nút "Cả lớp đúng giờ" rồi chạm bạn trễ/vắng; bấm lại ô đang chọn để gỡ; có "Xóa điểm danh" từng buổi và "Đặt lại toàn bộ" (chỉ xóa điểm danh, giữ điểm và nhận xét). Vắng = không chấm, không nhận xét, không tính vào nhận xét chung; trễ = AI nhắc nhẹ.
- **AI**: trình duyệt gọi Edge Function `supabase/functions/generate-feedback` (giữ khóa AI trong Supabase Secrets; nhà cung cấp tự chọn: có `GEMINI_API_KEY` → Gemini miễn phí qua Google AI Studio, mô hình mặc định `gemini-flash-lite-latest` (nhanh, vài giây; `gemini-3.8-flash` từng mất 25–150s) đổi bằng `GEMINI_MODEL`; mức suy nghĩ `GEMINI_THINKING` (mặc định `off`; mô hình "thinking" để mặc định có thể mất ~25s cho một nhận xét nhỏ), không thì Ollama Cloud với `OLLAMA_API_KEY`/`OLLAMA_MODEL`; ép bằng `AI_PROVIDER`). Yêu cầu dựng ở `domain/feedbackAi.ts` — **không có họ tên học viên** (dữ liệu trẻ em đi lên cloud). Trả về ba phần Điểm mạnh / Cần cải thiện / Lời khuyên.
- **Ba mức**: nhận xét từng học viên (`student`); **nhận xét chung** của buổi gom các học viên có mặt + sĩ số + ghi chú giáo viên (`class`); buổi 14 là **tổng kết khóa** (`course`: điểm trung bình, xu hướng đầu–cuối, chuyên cần, nhận xét các buổi checkpoint và hai buổi cuối, bài tập) rồi nhận xét chung cho cả khóa.
- **Bài tập về nhà**: tiêu chí bài tập có nút gợi ý điểm từ tỷ lệ nộp (`suggestHomeworkScore`); thống kê nộp bài đi kèm yêu cầu AI.
- **Độ cũ**: nhận xét lưu `generatedFrom` = băm của yêu cầu lúc tạo; đổi điểm/mô tả/điểm danh/bài tập sau đó thì hiện cảnh báo "nên tạo lại".

## 5. Quyết định kỹ thuật & bẫy đã trả giá

### 5.1 Mô hình dữ liệu

| Quyết định | Lý do |
|---|---|
| **Tách buổi (detach) thay vì bảng `task_occurrences`** | Giữ nguyên toàn bộ đường đọc hiện có. Đánh đổi: mỗi lần sửa lẻ sinh thêm một hàng — chấp nhận được. |
| **Thu nhập tính on-the-fly, không materialize** | Chuỗi lặp nở ra hàng trăm buổi; sinh giao dịch cho từng buổi sẽ sai ngay khi sửa lịch. |
| **Một bảng `transactions` cho ba vai trò** | Tránh JOIN và logic hợp nhất; phân biệt bằng cột là đủ. |
| **VND số nguyên, không đa tiền tệ** | Đơn giản hoá; format qua `Intl.NumberFormat('vi-VN')`. |

### 5.2 Bẫy dữ liệu

- **`parseLocalDate` thay cho `new Date("2026-07-20")`** — chuỗi ISO-chỉ-ngày bị JS parse là **UTC midnight**, nên ở múi giờ Việt Nam `.getDay()` trả sai thứ. Mọi so sánh ngày phải đi qua `parseLocalDate` / `diffInDays`.
- **Ép `numeric` → number ở tầng api** — Postgres `numeric` về qua wire là **chuỗi**; không ép thì `"100" + "50" = "10050"`.
- **`shiftSeriesForMove` nằm ở domain** — xem trước lúc kéo, ghi thật lúc thả và danh sách buổi trong form dùng chung một hàm, không thể lệch. Nó dịch **cả** `excluded/done/cancelled_dates`, không chỉ neo và tập thứ: dời khoá từ thứ Hai sang thứ Tư mà để `done_dates` nằm lại ở các thứ Hai thì 6 buổi đã dạy biến mất khỏi lịch **và khỏi thu nhập**, còn buổi đã xoá thì mọc lại vì ngày loại trừ không còn khớp quy tắc.
- **`saveWithScope` nhận `input.date` là ngày mới của *buổi đang sửa*, không phải ngày neo.** Form hiện ngày của buổi (mở buổi 14/9 thì ô ngày là 14/9); trước đây nhánh "toàn bộ chuỗi" ghi thẳng `date` đó làm neo, nên chỉ cần mở buổi giữa khoá rồi bấm Lưu là mọi buổi trước đó biến mất, và nhánh "buổi này và các buổi sau" dịch neo thêm đúng một khoảng bằng khoảng cách từ neo tới buổi → mất luôn buổi đang sửa. Nay store tính `delta = input.date − occurrenceDate` và dịch neo theo đó; kéo-thả cũng truyền ngày thả, không tự dịch neo nữa. Tập thứ: caller để nguyên thì store dịch, caller đổi thì tôn trọng (`sameWeekdaySet`).
- **"Cùng tên" chỉ là anh em khi cùng Mục/Mục con (`sameTemplate`).** Đồng bộ danh mục/ghi chú theo tên và "xoá tất cả cùng tên" từng so mỗi tên; từ khi task lấy tên theo Mục con, "Lớp 9A1" của MindX và "Lớp 9A1" của VAS là hai lớp — đồng bộ danh mục sang nhau sẽ xếp task vào danh mục mà mục của nó không thuộc về.
- **Kết quả buổi đi theo buổi.** Tách ("chỉ buổi này"), cắt ("từ buổi này trở đi"), loại (xoá một ngày) và gộp buổi bù đều dọn `done/cancelled_dates` tương ứng: buổi tách chỉ mang trạng thái của chính nó, đầu chuỗi chỉ giữ trạng thái trước điểm cắt. Không dọn thì dữ liệu đọc vẫn đúng (mọi đường đọc đi qua `occursOnDate` trước) nhưng hàng tích rác ngày vô nghĩa, và khi chuỗi được dịch ngày thì rác đó có thể khớp nhầm vào một buổi thật.
- **`mergeAsMakeup` với `input.id` phải ghi đè tại chỗ.** Task đang sửa mà bị gộp làm buổi bù thì hàng cũ vẫn còn nếu chỉ `insert` — thành hai buổi.
- **Chỉ publish state xem trước khi ô snap đổi** — `onDragMove` bắn theo từng pixel, mà quét trùng lịch là O(366×N).
- **"Đủ N buổi" khi sửa "buổi này và các buổi sau" là tổng của cả khoá, không phải thêm N buổi kể từ đây.** Sửa từ buổi 5 của một khoá 14 buổi và đặt N=10 phải dừng ở buổi 10 (6 buổi nữa), không chạy tới buổi 14. Nhánh `scope === 'following'` tính **số kết thúc mong muốn** = số theo lớp của buổi đầu hàng gốc + N − 1, rồi cấp cho hàng nối tiếp (và hàng "quay lại giá trị gốc" nếu có) đúng phần còn thiếu tính từ số theo lớp tại điểm cắt (`timelineAround` + `firstNumberFrom`) — dùng `occurrenceOrdinal` của hàng ở đây sẽ bỏ sót buổi bù chen trước điểm cắt và làm kế hoạch phình ra.
- **Kế hoạch là `recurrence_count`, và không có đường ghi nào được sửa ngầm nó.** Mọi cách "bớt buổi" (bỏ buổi dư, xoá từ buổi này trở đi, gộp buổi bù) đều **cắt bằng `recurrence_end_date`**. Lý do: kế hoạch của lớp được suy từ `số đầu + count − 1` của các hàng; trừ count đi một là "kế hoạch" tự co lại và buổi thứ 14 thật sự lập tức bị coi là dư. Hệ quả phải chấp nhận: một chuỗi "đủ N buổi" có thể mang thêm ngày kết thúc mà form trước đây giấu đi — nay form hiện dải "Đang dừng sớm" kèm nút gỡ.
- **Trong `buildClassTimeline`, neo số chỉ tiến, không lùi.** Hàng có `session_start_number` đặt lại bộ đếm ở buổi đầu của nó, nhưng chỉ khi số đó ≥ bộ đếm hiện tại. Không có luật này, một buổi lẻ cũ còn ghi "buổi 2" nằm sau buổi 6 sẽ kéo cả lớp đếm lại từ 2 và phát trùng số. Việc kiểm "buổi đang tạo phải lớn hơn buổi trước" (form + store, chỉ với hàng mới) là mặt còn lại của cùng luật.
- **Buổi Nghỉ không chiếm giờ, cũng không "có buổi".** Cả `findOverlappingTask` lẫn `findSameClassTask` dồn `cancelledDates` vào `excludedDates` trước khi so ngày (`withoutCancelled`, hai phía). Không làm vậy thì buổi bù cho một buổi Nghỉ, đặt cùng ngày khác giờ, bị chính buổi Nghỉ chặn; và cả tuần nghỉ Tết không xếp nổi một chuyến đi vì "trùng giờ" với những buổi đã nghỉ. Dồn như thế không đổi số thứ tự của ngày nào khác, vì `occurrenceOrdinal` vốn đã không cho cả hai loại ngày tiêu suất. Hệ quả UI: hai thẻ có thể chung giờ → lưới chia làn (`assignLanes`), không được giả định mỗi giờ tối đa một thẻ.
- **Ô "Đủ số buổi" đọc là số buổi cuối cùng khi khoá có đánh số, không phải số buổi cộng thêm.** `recurrenceCount` (lưu ở domain) vẫn luôn là **số buổi kế hoạch của hàng** — không đổi, mọi nơi khác (`describeRecurrence`, nhánh `scope === 'following'`, kế hoạch của lớp) vẫn tính đúng như cũ. Cái đổi là tầng UI: `RecurrenceEditor` nhận thêm prop `sessionStartNumber` và, khi khoá có đánh số, ô nhập/hiển thị **số buổi cuối cùng** (`count + start − 1`) thay vì số buổi thật — gõ "14" với "bắt đầu từ buổi 3" thì khoá dừng đúng ở buổi 14 (lưu `recurrenceCount = 12`), khớp với cách người dùng đọc nhãn trên thẻ. Không đánh số thì ô vẫn là số buổi thật như trước.

### 5.3 Bất biến của tầng UI

Độ sâu và màu nhấn được khai **một chỗ** thành token + lớp dùng chung, không phải mỗi component tự chọn `shadow-*`: một thẻ, một hộp thoại và một nút tự nghĩ ra bóng riêng thì đọc ra ba ứng dụng khác nhau.

| Lớp | Dùng cho |
|---|---|
| `app-canvas` | Nền trang: ba vệt radial rất rộng, `background-attachment: fixed` nên đứng yên khi cuộn |
| `surface-1/2/3` · `surface-overlay` | Thẻ, panel, hộp thoại — nền chuyển sắc rất nhẹ + bóng theo cấp |
| `elev-1/2/3` | Chỉ bóng, **không** nền chuyển sắc — cho ô đã có màu riêng (cảnh báo vàng, chip màu) |
| `btn-brand` · `btn-danger` · `btn-success` · `btn-warn` | Nút đặc: chuyển sắc chéo + **bóng đổ đúng màu của nút** + nhấn lún 1px |
| `btn-soft` | Nút chìm: đọc như một mặt phẳng nổi, không phải mảng màu |
| `seg-track` + `seg-on` | Bộ chọn phân đoạn: rãnh **lõm** vào mặt, viên đang chọn **nổi** lên khỏi nó |
| `tile-brand` | Ô vuông bo góc chứa icon tiêu đề |
| `stat-card` · `task-card` · `meter-fill` | Thẻ số liệu, thẻ trên lịch (bóng đổ theo màu lớp qua biến `--card-glow`), thanh tiến độ có vệt sáng dọc |
| `topbar` | Thanh trên: mờ + `backdrop-blur` để nội dung cuộn phía dưới vẫn cảm nhận được |

Giao diện theo kiểu **neumorphic**. Ba luật phải giữ:

- **Một màu nền duy nhất (`--nm-bg`) cho trang và mọi thứ trên nó.** Neumorphic chỉ đứng được khi bề mặt trùng màu nền, nên `index.css` (không nằm trong layer, để thắng utility) kéo `bg-white`, `bg-slate-50`, `dark:bg-slate-900/950` về `--nm-bg`. Màu có nghĩa (cảnh báo, chip, nút đặc) và nền trong suốt (`bg-white/80`) giữ nguyên.
- **Mỗi bóng là một cặp**: bóng sáng lên trái-trên, bóng tối xuống phải-dưới (`--nm-light` / `--nm-dark`). Vật **nổi** dùng cặp ở ngoài (`--elev-*`), vật **lõm** (ô nhập, rãnh `seg-track`, nút đang nhấn) dùng cặp `inset` (`--nm-inset`). Nút đặc có bóng tối nhuộm theo màu của nó (`--glow-*`). `--hairline` đã vô hiệu hoá vì mép sáng nằm sẵn trong bóng sáng.
- **Tối không dùng lại bóng của sáng**: `.dark` đổi `--nm-bg`, `--nm-light`, `--nm-dark` thành bộ riêng.

⚠️ Neumorphic có độ tương phản thấp: chữ `slate-400` trên `--nm-bg` ở sáng có thể khó đọc — chưa đo contrast.
- **`bg-transparent` không xoá được `surface-*`.** Các lớp này đặt `background-image`; muốn gỡ phải dùng `bg-none` (đã gặp: thẻ đăng nhập ở `md` trở lên vẫn hiện nền dù có `md:bg-transparent`). Ô có màu riêng thì dùng `elev-*` để khỏi bị nền trắng làm nhạt mất màu.

Mọi chuyển động (nâng, lún, phát sáng) đều bị tắt dưới `prefers-reduced-motion: reduce` — trạng thái tĩnh đã tự mang đủ nghĩa.

### 5.4 Hệ thống hình ảnh (`styles/index.css`)

- **`#root` phải là `flex-1 flex flex-col`.** `body` là flex column cao tối thiểu 100vh; nếu hộp gốc không giãn thì màn hình ngắn (trang đăng nhập) dừng lại giữa chừng cửa sổ thay vì phủ kín.
- **Thang giờ là tham số chạy, không phải hằng số.** Toàn màn hình phải nén 24 giờ vừa khung, nên mọi phép quy đổi pixel↔giờ trong `lib/dragTime.ts` đều nhận `hourPx` và **cố ý không có giá trị mặc định**: một thang giờ cũ âm thầm sẽ đặt thẻ và điểm thả sai giờ — khó phát hiện hơn nhiều so với lỗi thiếu tham số.
- **Ref callback của vùng cuộn phải ổn định.** `WeekCalendar`/`DayCalendar` gắn ref bằng `useCallback`, và chỉ nhảy tới 06:00 **một lần mỗi lần mount**. Ref dựng lại mỗi render sẽ bị React gỡ và gắn lại mỗi render, nên `scrollTop =` bên trong chạy lại mỗi render — hover một cột ngày cũng đủ kéo lưới về 06:00, trông y hệt "không cuộn được".
- **Header phải nằm TRONG vùng cuộn.** Là anh em phía trên, header rộng đủ khung còn lưới bên dưới mất phần thanh cuộn → tám cột lệch dần khỏi tiêu đề của chính mình.
- **Modal nhiều cột tự cuộn cần chiều cao cố định.** `Modal` mặc định `max-h-[90vh]` và chỉ phần thân cuộn — đủ cho form một cột. Form task truyền `fillHeight` (panel `md:h-[90vh]`) và `bodyClassName="md:flex md:flex-col"`, rồi mỗi vùng cuộn `overflow-y-auto min-h-0`; thiếu `min-h-0` ở bất kỳ mắt xích flex nào thì cột không cuộn mà tràn. Danh sách buổi trong cột phải là `relative` để `offsetTop` của dòng đang tạo tính theo danh sách, không theo modal — đó là cách nó tự cuộn tới buổi mới.
- **Ngưỡng bố cục phải tính theo CSS px, không theo inch màn hình.** Laptop 1366px ở tỉ lệ hiển thị 150% của Windows chỉ còn ~910 CSS px — dưới `lg` (1024). Bố cục "ba cột từ `lg`" vì thế hiện y như cũ trên đúng loại máy hay dùng nhất; form task chuyển sang hai cột từ `md` (768) rồi mới ba cột từ `lg`. Ở `md` cột hai và ba nằm trong **một** vùng cuộn, `lg:contents` gỡ vùng đó ra để chúng thành cột lưới thật sự.
- **Portal cho lớp nổi** (`lib/useOverlayHost.ts`): modal và toast gắn vào `document.fullscreenElement ?? document.body`. Toàn màn hình thật **chỉ vẽ cây con của phần tử fullscreen** — hộp thoại nằm ngoài không phải "bị che" mà là **không tồn tại trên màn hình**. Cùng file quy định thang z bằng số, cao hơn mọi class `z-*`.
- **Khoá thao tác** (`lib/actionLock.ts` + `ui/BusyShield.tsx`): mỗi lần chỉ một lệnh ghi. Lần bấm thừa bị **bỏ, không xếp hàng** — những cú bấm dồn lại gần như luôn là cùng một cú bấm lặp lại vì chưa thấy phản hồi; phát lại chúng sẽ xoá một buổi hai lần. Dải "Đang xử lý…" chỉ hiện sau 0,25 giây, dưới ngưỡng đó im lặng khỏi nhấp nháy. `SaveTaskResult` có riêng lý do `'busy'` để trường hợp này không phải giả làm `'collision'` — báo trùng lịch khi không hề trùng là nói dối người dùng.
- **Nhúng font được nhớ một lần mỗi phiên** (`lib/captureImage.ts`) và chạy sẵn ngay khi vào toàn màn hình. Phần nặng nhất của việc xuất ảnh không phải vẽ lịch mà là tải + base64 hoá font, và kết quả luôn giống nhau. Bộ lọc node phải kiểm `nodeType` trước khi gọi `hasAttribute`: thư viện khai kiểu là `HTMLElement` nhưng gọi cho **mọi** node, kể cả text node.

### 5.5 Vì sao tự viết DateField và SpectrumPicker

Cả `<input type="date">` lẫn `<input type="color">` đều là control **của trình duyệt**, trang không có quyền vẽ lại: mỗi máy một kiểu, không theo dark mode, lịch bật lên theo locale trình duyệt, và chuỗi hiện ra là `2026-08-27` thay vì thứ tự `27/08` dùng khắp app.

- **`ui/DateField.tsx`** — ba ô `dd / mm / yyyy` chặn giá trị sai **ngay lúc gõ** (phím vượt biên bị bỏ, không phải nhận-rồi-báo-lỗi), tự nhảy ô khi không còn chữ số nào thuộc về ô đó, `31/02` được kẹp về cuối tháng chứ không trôi sang tháng Ba, kèm lịch tháng tiếng Việt theo đúng tuỳ chọn đầu tuần. Một handler blur cho cả cụm — chốt từng ô riêng sẽ đọc ngày trước khi biết tháng mà nó phụ thuộc.
- **`ui/SpectrumPicker.tsx` + `lib/colorConvert.ts`** — ô vuông đậm/sáng + thanh tông màu, kéo bằng pointer capture nên ra khỏi khung vẫn kéo tiếp. **Tông màu giữ trong state riêng, không đọc ngược từ hex**: đen và trắng không có tông, đọc ngược thì kéo độ sáng về 0 là mất tông và không kéo lên lại được. Núm đổi viền trắng/đen theo luminance WCAG chứ không theo trung bình ba kênh — mắt nhạy với xanh lá hơn xanh dương nhiều.

---

## 6. Chất lượng & vận hành

| Hạng mục | Trạng thái |
|---|---|
| `npm run test` | **294 test / 14 file** — recurrence 77, earnings 44, classSessions 29, finance 25, overlap 24, analytics 23, taskStore 16, dateUtils 14, sessionChecklist 11, checklistQueue 9, classMilestones 7, schemaSupport 6, colorPresets 5, csv 4 |
| `npm run lint` | sạch, 0 cảnh báo |
| `npm run build` | thành công (chunk JS ~1000 kB / 281 kB gzip) |
| Migration | `0001` → `0011`, idempotent — `0010` là checklist theo lớp, `0011` là bài tập về nhà; cần chạy tay trên Supabase |

⚠️ **`0010` chưa chạy trên project đang dùng** (kiểm tra 21/9/2026: `job_activities.checklist` và `tasks.checklist_done` đều `42703 does not exist`). App vẫn chạy được nhờ `api/schemaSupport.ts`: `jobStore.load` dò cột một lần, thiếu thì mọi lệnh ghi tự bỏ hai field đó ra — trước khi có lớp này, **mọi thao tác lưu lịch đều hỏng** vì Postgres từ chối cả câu lệnh chỉ vì một cột lạ. Checklist chỉ lưu được sau khi chạy migration; trang Việc buổi hiện băng đỏ nhắc cho tới lúc đó.

**Chiến lược test**: chỉ unit-test hàm thuần ở `domain/`. Store và UI dựa vào typecheck + kiểm thử tay.

⚠️ `npm run typecheck -w apps/web` **không bắt được lỗi** (tsconfig kiểu solution). Cổng kiểm tra thật của web là `npm run build -w apps/web`.

```bash
npm install
cp .env.example apps/web/.env.local   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm run dev                            # http://localhost:5173
```

Migration: mở Supabase SQL Editor, chạy `0001` → `0011` theo thứ tự.

---

## 7. Chưa có

| Thiếu | Ghi chú |
|---|---|
| **SMTP riêng** | Email đặt lại mật khẩu dùng sender mặc định Supabase — vài email/giờ, dễ vào spam |
| Ngân sách theo tuần/quý/năm | Hạn mức chỉ đặt theo tháng |
| Cảnh báo khi sắp vượt hạn mức | Phải mở trang Thu chi mới thấy |
| Nhắc chốt lương định kỳ | Phải tự nhớ |
| Xuất CSV cho sổ thu chi · xuất PDF | CSV hiện chỉ xuất lịch làm việc |
| Kéo-thả trong xem Tháng | Ô tháng không có trục giờ; bấm số ngày để mở lịch Tuần rồi kéo |
| Lịch lễ Việt Nam dựng sẵn | Có công cụ nghỉ hàng loạt, nhưng ngày Tết/lễ phải tự nhập |
| Hoàn tác ngoài thao tác xoá | Sửa giờ, kéo-thả chưa hoàn tác được |
| App mobile · chạy offline | Web chạy tốt trên điện thoại; `packages/core` đã tách sẵn |
| CI, test store/UI, error boundary | Xem §8.3 |

---

## 8. Đề xuất cải tiến

Xếp theo giá trị thực tế, không theo độ khó.

### 8.1 Sản phẩm — đáng làm trước

**① Công nợ theo Mục con, không chỉ theo kỳ.**
`is_received` hiện gắn ở dòng chốt lương của **cả kỳ**. Thực tế lớp 9A1 đóng đủ còn lớp 8B nợ hai tháng — hệ thống không tra ra được ai đang nợ. Thêm trạng thái thu tiền ở cấp Mục con và một màn hình *Đang nợ* (lớp · số buổi · số tiền · nợ bao lâu). Dùng lại nguyên bảng `transactions` và ba tầng phân loại đã có, nên phần lớn là màn hình mới chứ không phải đổi mô hình dữ liệu. **Đây là mục duy nhất mà thiếu nó là mất tiền thật.**

**② Chi phí biến đổi cho Mục kiểu Linh động (Grab).**
Thu nhập Grab hiện là **doanh thu gộp**; trừ xăng và hao mòn mới ra tiền thật. Thêm ô km hoặc chi phí ước tính cho mỗi ca, rồi hiện **thu nhập ròng theo giờ** cạnh cùng chỉ số đó của việc dạy. Sau vài tuần sẽ trả lời được câu hỏi mà cả app đang phục vụ gián tiếp nhưng chưa hỏi thẳng: *ca Grab tối có đáng đổi lấy một lớp dạy thêm không.*

**③ PWA + đọc được khi mất mạng.**
Lịch được xem ngoài đường, giữa ca chạy, mạng chập chờn. Cache dữ liệu tuần hiện tại và cho cài lên màn hình chính. **Không cần ghi offline** — chỉ cần mở ra là thấy lịch thay vì màn hình trắng. Lấy ~80% lợi ích của app mobile với ~5% công sức.

### 8.2 Sản phẩm — vòng sau

- **Nhắc trước giờ dạy** qua Notification API (30 phút trước). Chỉ chạy khi tab còn mở → phải nói rõ trong cài đặt, kẻo tin nhầm rồi lỡ buổi.
- **Điểm danh buổi học**, nối thẳng vào dạy bù: học sinh nghỉ thì đánh dấu, hệ thống đề xuất xếp bù và không tính tiền buổi đó.
- **Mục tiêu thu nhập tháng** + thanh tiến độ + dự báo tuyến tính — biến trang Thu chi từ chỗ *nhìn lại* thành chỗ *quyết định tuần tới có nhận thêm lớp không*.
- **Ô tìm kiếm nhanh `Ctrl+K`** (tên lớp, tên việc, số tiền). App đã có 12 phím tắt, đây là mảnh còn thiếu.
- **Hoàn tác cho sửa và kéo-thả**, dùng lại cơ chế đã có của xoá.
- **Lịch lễ Việt Nam dựng sẵn** — Tết âm lịch cần bảng tra, không tính được bằng công thức đơn giản.

### 8.3 Kỹ thuật & chất lượng

| Việc | Vì sao đáng làm |
|---|---|
| **Sửa `typecheck` của apps/web** | Đang không bắt lỗi gì mà vẫn báo "sạch" — một cổng kiểm tra **giả** còn nguy hiểm hơn không có cổng nào. Việc rẻ nhất trong bảng này. |
| **CI GitHub Actions** (`test` + `lint` + `build`) | Repo hiện **chưa phải git repo**, nên chưa có lịch sử và mọi thao tác xoá là không hồi lại được. `git init` trước, rồi mới nói tới CI. |
| **Error boundary + màn hình lỗi** | Hiện một exception khi render là **trắng màn hình**, không thông báo, không đường thoát. |
| **Test cho store** (client giả) | Store đã là factory nhận `client` — hạ tầng để test đã có sẵn, chỉ chưa dùng. `saveWithScope` là hàm phức tạp nhất hệ thống mà chưa có test nào. |
| **Tách `chart.js` sang dynamic import** | Chunk 930 kB, trong đó Chart.js chỉ dùng ở Phân tích và Thu chi — trang Lịch đang phải tải nó không lý do. |
| **Index cho `tasks(user_id, date)`** | Truy vấn chính lọc theo cả hai cột; hiện chỉ có index `user_id`. |
| **Playwright cho luồng đã đăng nhập** | Toàn bộ kiểm thử tự động dừng ở trang đăng nhập; mọi tính năng lõi đang chỉ được kiểm bằng tay. Cần một tài khoản test **riêng**, không dùng project thật. |
| **Rà a11y** | DateField/SpectrumPicker mới đã có `aria-*` và điều hướng bàn phím, nhưng chưa quét toàn app; contrast dark mode chưa đo. |

### 8.4 Nợ khái niệm nên trả sớm

**Đổi tên `jobs` → `groups` (hoặc `subjects`).** Bảng cấp 2 giờ chứa cả Gym lẫn Xem phim, nhưng tên bảng, tên kiểu `Job`, và tên biến khắp nơi vẫn nói "công việc". Mỗi người mới đọc code sẽ hiểu nhầm một lần; mỗi tính năng mới lại đắp thêm một lớp nữa lên cái tên sai. Càng để lâu càng đắt — nhưng phải làm **sau** khi có git và CI, vì đây đúng kiểu thay đổi cần lưới an toàn.

---

## 9. Ràng buộc khi phát triển tiếp

- **Chưa phải git repo** → mọi thao tác xoá file là vĩnh viễn. Nên `git init` trước tiên.
- **Không tạo tài khoản thật trên project Supabase đang dùng** để kiểm thử.
- `npm run build -w apps/web` là cổng kiểm tra thật của web; `npx tsc --noEmit -p packages/core` cho phần lõi.
- Thư mục `public/` rỗng ở gốc repo đang bị OneDrive khoá, chưa xoá được.
