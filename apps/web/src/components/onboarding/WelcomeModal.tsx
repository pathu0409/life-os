import { Modal } from '../ui/Modal';
import { useAuthStore } from '../../lib/stores';

const STEPS: { icon: string; title: string; body: string }[] = [
  {
    icon: 'fa-calendar-week',
    title: 'Lịch tuần trực quan',
    body: 'Nhấp đúp vào một ô giờ trống để thêm task, hoặc bấm vào một task đã có để xem chi tiết.',
  },
  {
    icon: 'fa-hand-pointer',
    title: 'Kéo-thả để sắp lịch',
    body: 'Kéo một task để dời giờ hoặc ngày, kéo cạnh dưới để đổi thời lượng. Giữ Alt trong lúc kéo để nhân bản — chỗ nào trùng lịch sẽ hiện đỏ ngay.',
  },
  {
    icon: 'fa-arrows-rotate',
    title: 'Lặp lại linh hoạt',
    body: 'Lặp theo các thứ tùy chọn trong tuần (T2/T4/T6...) hoặc theo chu kỳ N ngày, có thể đặt ngày kết thúc hoặc để vô hạn.',
  },
  {
    icon: 'fa-wand-magic-sparkles',
    title: 'Sao chép & mẫu lịch trình',
    body: 'Nút "Công cụ lịch" giúp sao chép cả một ngày/tuần sang chỗ khác, hoặc lưu lịch trình quen thuộc thành mẫu để dùng lại.',
  },
  {
    icon: 'fa-sitemap',
    title: 'Ba cấp: Danh mục → Mục → Mục con',
    body: 'Mỗi task chọn một Danh mục (Công việc, Cá nhân, Giải trí). Trong danh mục có nhiều Mục (MindX, VAS, Gym), và mỗi mục có thể chia tiếp thành Mục con (Lớp A, Ngực + tay sau). Cấp 2 và 3 đều không bắt buộc.',
  },
  {
    icon: 'fa-briefcase',
    title: 'Mục có lương',
    body: 'Mục nào là việc kiếm tiền thì khai đơn giá: theo giờ, theo tiết, khoán buổi, lương tháng hoặc nhập tay mỗi ngày. Mục không lương (Gym, Xem phim) chỉ để sắp xếp lịch.',
  },
  {
    icon: 'fa-wallet',
    title: 'Thu chi tự động',
    body: 'Thu nhập được tính thẳng từ lịch — không phải nhập hai lần. Cuối kỳ bấm "Chốt lương" để theo dõi đã nhận hay chưa, và ghi chi tiêu vào cùng một sổ.',
  },
  {
    icon: 'fa-palette',
    title: 'Danh mục & màu sắc',
    body: 'Vào "Quản lý danh mục" ở sidebar để đổi tên, chọn màu (dựng sẵn hoặc tự chọn) và đặt mục tiêu giờ/tuần.',
  },
  {
    icon: 'fa-chart-line',
    title: 'Phân tích thời gian',
    body: 'Nút "Phân Tích" cho biết bạn dùng thời gian vào đâu — theo tuần, tháng, quý hoặc năm, kèm xuất báo cáo CSV.',
  },
  {
    icon: 'fa-keyboard',
    title: 'Phím tắt',
    body: 'Nhấn N để thêm task, mũi tên để chuyển tuần, T về hôm nay, / để tìm kiếm. Nhấn ? để xem đầy đủ.',
  },
];

export function WelcomeModal() {
  const user = useAuthStore((s) => s.user);
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const onboarded = user?.user_metadata?.onboarded === true;

  function handleDismiss() {
    void updatePreferences({ onboarded: true });
  }

  return (
    <Modal
      open={!!user && !onboarded}
      onClose={handleDismiss}
      maxWidthClass="max-w-lg"
      zIndexClass="z-50"
      header={
        <div className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-indigo-700 text-white px-6 py-6 shrink-0">
          <div className="w-11 h-11 bg-white/10 backdrop-blur rounded-xl flex items-center justify-center border border-white/10 mb-3">
            <i className="fa-solid fa-hourglass-half text-lg" />
          </div>
          <h3 className="text-lg font-bold">Chào mừng đến với Life OS</h3>
          <p className="text-xs text-indigo-200 mt-1">Vài điều nên biết trước khi bắt đầu.</p>
        </div>
      }
      footer={
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full py-2.5 btn-brand font-semibold text-sm rounded-xl transition-all"
          >
            Bắt đầu ngay
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-4">
        {STEPS.map((step) => (
          <div key={step.title} className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <i className={`fa-solid ${step.icon} text-sm`} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{step.title}</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{step.body}</p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
