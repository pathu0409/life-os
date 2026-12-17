import { describe, expect, it } from 'vitest';
import { isMissingColumnError } from '../schemaSupport';

describe('isMissingColumnError', () => {
  it('recognises the Postgres error a read gets (42703)', () => {
    // Verbatim from the live project before migration 0010 was applied.
    const error = { code: '42703', details: null, hint: null, message: 'column tasks.checklist_done does not exist' };
    expect(isMissingColumnError(error, 'checklist_done')).toBe(true);
  });

  it('recognises the PostgREST error a write gets (PGRST204)', () => {
    const error = {
      code: 'PGRST204',
      message: "Could not find the 'checklist' column of 'job_activities' in the schema cache",
    };
    expect(isMissingColumnError(error, 'checklist')).toBe(true);
  });

  it('does not treat a permission failure as a missing column', () => {
    const error = { code: '42501', message: 'permission denied for table tasks' };
    expect(isMissingColumnError(error, 'checklist_done')).toBe(false);
  });

  it('does not treat a row-level-security refusal as a missing column', () => {
    const error = { code: '42501', message: 'new row violates row-level security policy for table "tasks"' };
    expect(isMissingColumnError(error, 'checklist_done')).toBe(false);
  });

  it('ignores a missing-column error about some other column', () => {
    const error = { code: '42703', message: 'column tasks.notes does not exist' };
    expect(isMissingColumnError(error, 'checklist_done')).toBe(false);
  });

  it('is safe on the shapes an error is not', () => {
    expect(isMissingColumnError(null, 'checklist')).toBe(false);
    expect(isMissingColumnError(undefined, 'checklist')).toBe(false);
    expect(isMissingColumnError('boom', 'checklist')).toBe(false);
    expect(isMissingColumnError({ code: '42703' }, 'checklist')).toBe(false);
  });
});
