import { describe, expect, it } from 'vitest';
import { milestoneFor, milestoneRuleFor } from '../classMilestones';

describe('milestoneRuleFor', () => {
  it('reads the curriculum off the class code in the name', () => {
    expect(milestoneRuleFor('C4K-2409')?.code).toBe('C4K');
    expect(milestoneRuleFor('ROB01')?.code).toBe('ROB');
  });

  it('ignores case and surrounding words', () => {
    expect(milestoneRuleFor('Lớp c4k 2409 sáng T7')?.code).toBe('C4K');
  });

  it('does not match a code that runs on from another word', () => {
    // "PROB-2" is a class whose name merely ends in ROB, not a ROB class.
    expect(milestoneRuleFor('PROB-2')).toBeNull();
  });

  it('has no rule for a class with no code, or no class at all', () => {
    expect(milestoneRuleFor('Lớp 9A1')).toBeNull();
    expect(milestoneRuleFor(null)).toBeNull();
    expect(milestoneRuleFor('')).toBeNull();
  });
});

describe('milestoneFor', () => {
  it('marks the checkpoints and the demo of a C4K class', () => {
    expect(milestoneFor('C4K-2409', 5)).toBe('checkpoint');
    expect(milestoneFor('C4K-2409', 9)).toBe('checkpoint');
    expect(milestoneFor('C4K-2409', 14)).toBe('demo');
  });

  it('uses ROB’s own numbers, which differ from C4K’s', () => {
    expect(milestoneFor('ROB-01', 4)).toBe('checkpoint');
    expect(milestoneFor('ROB-01', 8)).toBe('checkpoint');
    // 5 and 9 are ordinary sessions here, even though they are checkpoints for C4K.
    expect(milestoneFor('ROB-01', 5)).toBeNull();
    expect(milestoneFor('ROB-01', 9)).toBeNull();
    expect(milestoneFor('ROB-01', 14)).toBe('demo');
  });

  it('marks nothing for an ordinary session, an unnumbered one, or a class with no code', () => {
    expect(milestoneFor('C4K-2409', 6)).toBeNull();
    expect(milestoneFor('C4K-2409', null)).toBeNull();
    expect(milestoneFor('Lớp 9A1', 5)).toBeNull();
  });
});
