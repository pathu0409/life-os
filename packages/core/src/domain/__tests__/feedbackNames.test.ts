import { describe, expect, it } from 'vitest';
import { anonymizeRequest, fillName, givenName } from '../feedbackNames';

const students = [
  { id: 'a', name: 'Nguyễn Văn Minh' },
  { id: 'b', name: 'Trần Lan' },
];

describe('feedbackNames', () => {
  it('takes the last word as the given name', () => {
    expect(givenName('  Nguyễn Văn Minh ')).toBe('Minh');
  });

  it('hides names: the student becomes a token, others become "một học viên"', () => {
    const out = anonymizeRequest({ note: 'Bạn Minh làm nhanh, Lan chậm hơn Minh', list: ['Trần Lan ok'] }, students, 'a');
    expect(out.note).toBe('{{TEN}} làm nhanh, một học viên chậm hơn {{TEN}}');
    expect(out.list[0]).toBe('một học viên ok');
    expect(JSON.stringify(out)).not.toMatch(/Minh|Lan/);
  });

  it('turns every name into "học viên" for a class comment', () => {
    const out = anonymizeRequest({ c: 'bạn Lan và Minh tập trung' }, students, null);
    expect(out.c).toBe('học viên và học viên tập trung');
  });

  it('does not touch words that merely contain a name', () => {
    expect(anonymizeRequest({ c: 'Minhh và Lanh' }, students, null).c).toBe('Minhh và Lanh');
  });

  it('fills the real given name back in', () => {
    const out = fillName({ strengths: 'bạn {{TEN}} chủ động. {{TEN}} tiến bộ.', advice: '' }, 'Nguyễn Văn Minh');
    expect(out.strengths).toBe('Minh chủ động. Minh tiến bộ.');
  });
});

import { classTextToHtml, feedbackToHtml, normalizeFeedback } from '../feedback';

describe('copy formats', () => {
  it('colours and bolds the three titles of a personal comment', () => {
    const html = feedbackToHtml({ strengths: 'A', improvements: 'B', advice: 'C' });
    expect(html).toContain('<b><span style="color:#15803d">Điểm mạnh:</span></b> A');
    expect(html).toContain('color:#c2410c');
    expect(html).toContain('color:#4338ca');
  });

  it('keeps the class comment as one paragraph, and merges an old three-part one', () => {
    expect(classTextToHtml('Cả lớp tốt.')).toBe('<p>Cả lớp tốt.</p>');
    const book = normalizeFeedback({ classNotes: { '1': { strengths: 'X.', improvements: 'Y.', advice: 'Z.' } } });
    expect(book.classNotes['1']!.text).toBe('X. Y. Z.');
  });
});
