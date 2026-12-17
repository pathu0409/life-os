/**
 * Tên học viên và AI.
 *
 * AI chạy trên cloud nên KHÔNG bao giờ nhận tên thật. Nhận xét riêng từng bạn gọi
 * bạn đó là "bạn {{TEN}}"; trình duyệt thay `{{TEN}}` bằng tên gọi thật sau khi nhận
 * kết quả. Mọi chữ gửi đi (ghi chú, nhận xét cũ…) được gỡ tên trước.
 */

export const NAME_TOKEN = '{{TEN}}';

export interface NameRef {
  id: string;
  name: string;
}

/** Tên gọi của học viên: từ cuối của họ tên ("Nguyễn Văn Minh" → "Minh"). */
export function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Thay tên (đầy đủ trước, rồi tên gọi) trong một chuỗi; "bạn Minh" đi liền thì thay cả cụm. */
function scrubString(text: string, students: NameRef[], ownId: string | null, ownReplacement: string, otherReplacement: string): string {
  let out = text;
  const forms = students
    .flatMap((s) => {
      const full = s.name.trim();
      const given = givenName(full);
      const replacement = s.id === ownId ? ownReplacement : otherReplacement;
      return [full, given].filter((n) => n.length >= 2).map((n) => ({ n, replacement }));
    })
    .sort((a, b) => b.n.length - a.n.length);
  for (const { n, replacement } of forms) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:[Bb]ạn\\s+)?${escapeRegExp(n)}(?![\\p{L}\\p{N}])`, 'gu'), replacement);
  }
  return out;
}

function mapStrings<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === 'string') return fn(value) as T;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)])) as T;
  }
  return value;
}

/**
 * Bản yêu cầu an toàn để gửi AI. `ownId` là học viên đang được nhận xét: tên bạn đó
 * thành "{{TEN}}", tên các bạn khác thành "một học viên". Với nhận xét chung
 * (`ownId` null) mọi tên thành "học viên".
 */
export function anonymizeRequest<T>(request: T, students: NameRef[], ownId: string | null): T {
  const own = NAME_TOKEN;
  const other = ownId === null ? 'học viên' : 'một học viên';
  return mapStrings(request, (s) => scrubString(s, students, ownId, own, other));
}

/** Đưa tên gọi thật vào chỗ `{{TEN}}` của nhận xét AI viết. */
export function fillName<T extends Record<string, unknown>>(text: T, fullName: string): T {
  const given = givenName(fullName);
  // AI đôi khi vẫn viết "bạn {{TEN}}" dù được dặn chỉ dùng tên: bỏ chữ "bạn" đi kèm cho tự nhiên.
  const withBan = new RegExp('(?<![\\p{L}])[Bb]ạn\\s+' + escapeRegExp(NAME_TOKEN), 'gu');
  return mapStrings(text, (s) => s.replace(withBan, NAME_TOKEN).split(NAME_TOKEN).join(given));
}
