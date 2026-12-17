import { classTextToHtml, classTextToPlain,feedbackToHtml, feedbackToPlainText, hasFeedbackText, type FeedbackText } from '@life-os/core';
import { useToastStore } from '../../lib/toastStore';
import { FIELD_CLASS } from './feedbackStyle';

const PARTS: { key: keyof FeedbackText; label: string; icon: string; tone: string; placeholder: string }[] = [
  {
    key: 'strengths',
    label: 'Điểm mạnh',
    icon: 'fa-thumbs-up',
    tone: 'text-emerald-600 dark:text-emerald-400',
    placeholder: 'Khả năng, ưu điểm, tiến bộ rõ rệt…',
  },
  {
    key: 'improvements',
    label: 'Điểm cần cải thiện',
    icon: 'fa-seedling',
    tone: 'text-amber-600 dark:text-amber-400',
    placeholder: 'Cần cải thiện thêm về… / Chú ý hơn khi…',
  },
  {
    key: 'advice',
    label: 'Lời khuyên',
    icon: 'fa-lightbulb',
    tone: 'text-indigo-600 dark:text-indigo-400',
    placeholder: 'Khuyến khích làm thêm… / Rèn luyện thêm…',
  },
];

/** Rich copy keeps bold and colour; where it is unsupported, plain text. */
async function copyRich(html: string, plain: string) {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ]);
  } else {
    await navigator.clipboard.writeText(plain);
  }
}

interface ThreePartEditorProps {
  value: FeedbackText;
  onChange: (patch: Partial<FeedbackText>) => void;
  disabled?: boolean;
}

/** The three parts of a comment as three editable fields, plus a button that copies them as one text for the center's own system. */
export function ThreePartEditor({ value, onChange, disabled }: ThreePartEditorProps) {
  const showToast = useToastStore((s) => s.show);

  async function copy() {
    try {
      await copyRich(feedbackToHtml(value), feedbackToPlainText(value));
      showToast('Đã sao chép nhận xét — dán vào hệ thống của trung tâm.', 'emerald');
    } catch {
      showToast('Không sao chép được, hãy bôi đen rồi sao chép thủ công.', 'rose', 'fa-solid fa-triangle-exclamation');
    }
  }

  return (
    <div className="space-y-3">
      {PARTS.map((part) => (
        <label key={part.key} className="block">
          <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide mb-1 ${part.tone}`}>
            <i className={`fa-solid ${part.icon} text-[10px]`} />
            {part.label}
          </span>
          <textarea
            value={value[part.key]}
            disabled={disabled}
            onChange={(e) => onChange({ [part.key]: e.target.value })}
            rows={Math.min(6, Math.max(2, Math.ceil(value[part.key].length / 60)))}
            placeholder={part.placeholder}
            className={FIELD_CLASS}
          />
        </label>
      ))}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!hasFeedbackText(value)}
          onClick={copy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <i className="fa-solid fa-copy text-[11px]" />
          Sao chép
        </button>
      </div>
    </div>
  );
}

/** The class-wide comment: one paragraph, ready to send as it is. */
export function ClassTextEditor({ value, onChange, disabled }: { value: string; onChange: (text: string) => void; disabled?: boolean }) {
  const showToast = useToastStore((s) => s.show);

  async function copy() {
    try {
      await copyRich(classTextToHtml(value), classTextToPlain(value));
      showToast('Đã sao chép nhận xét chung.', 'emerald');
    } catch {
      showToast('Không sao chép được, hãy bôi đen rồi sao chép thủ công.', 'rose', 'fa-solid fa-triangle-exclamation');
    }
  }

  return (
    <div className="space-y-2">
      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
        <i className="fa-solid fa-people-group text-[10px]" />
        Nhận xét chung gửi phụ huynh
      </span>
      <textarea
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={Math.min(12, Math.max(5, value.split('\n').length + 1))}
        placeholder="Mỗi đoạn một dòng, không gạch đầu dòng: điểm nổi bật của cả lớp, điều cần rèn thêm và việc nên làm tiếp…"
        className={FIELD_CLASS}
      />
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!value.trim()}
          onClick={copy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <i className="fa-solid fa-copy text-[11px]" />
          Sao chép
        </button>
      </div>
    </div>
  );
}
