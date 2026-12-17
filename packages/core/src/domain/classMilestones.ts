/**
 * The sessions of a course that are not like the others.
 *
 * A MindX curriculum fixes these by class code, not by teacher: every C4K
 * class is assessed at buổi 5 and 9 and demos at 14, every ROB class at 4 and
 * 8 and demos at 14. Because the rule belongs to the curriculum rather than to
 * any one class, it is read off the mục con's name — where the code already
 * lives ("C4K-2409", "ROB01") — instead of being re-declared on every class.
 */

export type MilestoneKind = 'checkpoint' | 'demo';

export interface MilestoneRule {
  /** The code as it is written in a class name. Matched case-insensitively. */
  code: string;
  /** Sessions that are assessments. */
  checkpoints: number[];
  /** The closing session. The course ends here — nothing after it is taught. */
  demo: number;
}

/**
 * The curricula whose sessions carry milestones, newest first is irrelevant —
 * order only decides which wins if a class name somehow carries two codes.
 *
 * Adding a curriculum is adding a row here; nothing else in the app knows the
 * numbers.
 */
export const CLASS_MILESTONE_RULES: MilestoneRule[] = [
  { code: 'C4K', checkpoints: [5, 9], demo: 14 },
  { code: 'ROB', checkpoints: [4, 8], demo: 14 },
];

export const MILESTONE_LABEL: Record<MilestoneKind, string> = {
  checkpoint: 'Checkpoint',
  demo: 'Demo',
};

export const MILESTONE_DESCRIPTION: Record<MilestoneKind, string> = {
  checkpoint: 'Buổi checkpoint — có bài đánh giá',
  demo: 'Buổi demo — buổi cuối của lớp',
};

/**
 * Whether `name` carries `code` as a class code.
 *
 * The code must not run on from a letter or digit before it, so "PROB-2" is
 * not a ROB class, while both "ROB-01" and "ROB01" are. Nothing is required
 * *after* the code, since that is where the class's own number goes.
 */
function namesCode(name: string, code: string): boolean {
  const haystack = name.toUpperCase();
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(code, from);
    if (at === -1) return false;
    const before = at === 0 ? '' : (haystack[at - 1] ?? '');
    if (!/[A-Z0-9]/.test(before)) return true;
    from = at + 1;
  }
}

/** The curriculum a class name belongs to, or null for a class with no code. */
export function milestoneRuleFor(className: string | null | undefined): MilestoneRule | null {
  if (!className) return null;
  return CLASS_MILESTONE_RULES.find((rule) => namesCode(className, rule.code)) ?? null;
}

/** What session number `sessionNumber` is under `rule` — nothing special, an assessment, or the demo. */
export function milestoneOf(rule: MilestoneRule | null, sessionNumber: number | null): MilestoneKind | null {
  if (!rule || sessionNumber === null) return null;
  if (sessionNumber === rule.demo) return 'demo';
  return rule.checkpoints.includes(sessionNumber) ? 'checkpoint' : null;
}

/** {@link milestoneOf} straight from a class name — the form most callers want. */
export function milestoneFor(className: string | null | undefined, sessionNumber: number | null): MilestoneKind | null {
  return milestoneOf(milestoneRuleFor(className), sessionNumber);
}

/** "Checkpoint · buổi 5" — what a badge's tooltip says. */
export function milestoneTitle(kind: MilestoneKind, sessionNumber: number | null): string {
  const where = sessionNumber === null ? '' : ` · buổi ${sessionNumber}`;
  return `${MILESTONE_DESCRIPTION[kind]}${where}`;
}
