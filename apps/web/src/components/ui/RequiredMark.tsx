/**
 * The red asterisk on a field the form will not submit without.
 *
 * Hidden from screen readers on purpose — every field it marks also carries the
 * native `required` attribute, which announces the same thing properly. The
 * asterisk is a visual shorthand, not a second source of truth.
 */
export function RequiredMark() {
  return (
    <span className="text-rose-500 dark:text-rose-400 font-bold" title="Bắt buộc nhập" aria-hidden="true">
      *
    </span>
  );
}
