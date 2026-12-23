import { NumberField } from '../ui/NumberField';

export type ClassKind = 'lec' | 'supply' | 'makeup' | 'judge';

export interface MakeupOption {
  key: string;
  label: string;
}

const KINDS: { key: ClassKind; title: string; hint: string; icon: string }[] = [
  { key: 'lec', title: 'LEC', hint: 'Khóa nhiều buổi, tính theo buổi', icon: 'fa-layer-group' },
  { key: 'supply', title: 'Supply', hint: 'Dạy thay 1 buổi', icon: 'fa-people-arrows' },
  { key: 'makeup', title: 'Bù', hint: 'Dạy bù cho một buổi', icon: 'fa-calendar-plus' },
  { key: 'judge', title: 'Judge', hint: 'Làm giám khảo, không đứng lớp', icon: 'fa-gavel' },
];

interface ClassKindPickerProps {
  kind: ClassKind | null;
  onChange: (kind: ClassKind | null) => void;
  /** LEC: how many sessions the course has. */
  sessionCount: number;
  onSessionCount: (count: number) => void;
  /** Bù: the running sessions of the class this one can stand in for. */
  makeupOptions: MakeupOption[];
  replaceKey: string;
  onReplace: (key: string) => void;
}

/** What kind of teaching this is — fills in the recurrence, numbering and pay flags so none of them has to be hunted for. */
export function ClassKindPicker(props: ClassKindPickerProps) {
  const { kind } = props;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-3">
      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Hình thức lớp</p>
      <div role="radiogroup" aria-label="Hình thức lớp" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {KINDS.map((k) => {
          const active = kind === k.key;
          return (
            <button
              key={k.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => props.onChange(active ? null : k.key)}
              title={active ? 'Bấm lần nữa để bỏ chọn' : k.hint}
              className={`rounded-lg border px-2 py-2 text-center transition-all ${
                active
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10'
              }`}
            >
              <i className={`fa-solid ${k.icon} text-sm block mb-0.5`} />
              <span className="block text-xs font-bold">{k.title}</span>
              <span className={`block text-[10px] leading-tight ${active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {k.hint}
              </span>
            </button>
          );
        })}
      </div>

      {kind === 'lec' && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-medium">Khóa gồm</span>
          <NumberField value={props.sessionCount} min={1} max={500} onChange={props.onSessionCount} aria-label="Số buổi của khóa" />
          <span className="font-medium">buổi — lặp hàng tuần, đánh số từ đầu, đủ buổi thì tự dừng.</span>
        </div>
      )}
      {kind === 'supply' && (
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Một buổi duy nhất, không lặp. Muốn thẻ ghi đúng “Buổi N” của lớp mình dạy thay thì bật <b>Đánh số buổi</b> ở dưới.
        </p>
      )}
      {kind === 'judge' && (
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Một buổi duy nhất, không lặp. Buổi này <b>không chiếm số buổi</b> của lớp nên không làm đổi “Buổi x/N”. Tiền tính theo đơn giá của mục như buổi thường; muốn
          khác thì nhập ở “Tiền riêng buổi này”.
        </p>
      )}
      {kind === 'makeup' && (
        <label className="block text-xs text-slate-600 dark:text-slate-300">
          <span className="font-medium block mb-1">Dạy bù cho buổi</span>
          <select
            value={props.replaceKey}
            onChange={(e) => props.onReplace(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">— Buổi bù thêm, không thay buổi nào —</option>
            {props.makeupOptions.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            Chọn một buổi thì buổi đó chỉ bị bỏ khi bạn lưu buổi bù này. Buổi bù tính lương theo tỉ lệ dạy bù của mục.
          </span>
        </label>
      )}
    </div>
  );
}
