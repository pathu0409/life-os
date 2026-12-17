import type { FeedbackRequest, FeedbackResponse, TeacherTitle } from '@life-os/core';
import { supabase } from './supabase';

const FUNCTION_NAME = 'generate-feedback';

/** Pulls the server's own message out of a failed function call. */
async function messageOf(error: unknown): Promise<string> {
  const e = error as { message?: string; context?: { status?: number; json?: () => Promise<{ error?: string }> } };
  const status = e.context?.status;
  if (e.context && typeof e.context.json === 'function') {
    try {
      const body = await e.context.json();
      if (body?.error) return body.error;
    } catch {
      /* fall through to the generic wording */
    }
  }
  if (status === 404) return 'Chưa triển khai chức năng AI (Edge Function generate-feedback) trên Supabase.';
  if (status === 401) return 'Phiên đăng nhập hết hạn — tải lại trang rồi thử lại.';
  return e.message || 'Không gọi được AI, thử lại nhé.';
}

/**
 * Asks the `generate-feedback` Edge Function (which holds the Ollama key) to
 * write the three-part comment for `request`. Throws an Error with a message
 * fit to show the teacher.
 */
const TIMEOUT_MS = 90_000;

async function invokeFunction(request: FeedbackRequest, teacher: TeacherTitle): Promise<unknown> {
  // A call that hangs must end with a message, not a spinner that never stops.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('AI phản hồi quá lâu (hơn 90 giây). Chờ một lúc rồi thử lại, hoặc kiểm tra Logs của hàm generate-feedback trên Supabase.')),
      TIMEOUT_MS
    );
  });
  const { data, error } = await Promise.race([supabase.functions.invoke(FUNCTION_NAME, { body: { ...request, teacher } }), timeout]).finally(() =>
    clearTimeout(timer)
  );
  if (error) throw new Error(await messageOf(error));
  return data;
}

/** Nhận xét chung: AI viết một đoạn gộp. */
export async function requestClassText(request: FeedbackRequest, teacher: TeacherTitle): Promise<string> {
  const out = (await invokeFunction(request, teacher)) as { text?: unknown } | null;
  if (!out || typeof out.text !== 'string' || !out.text.trim()) {
    throw new Error('AI trả về kết quả không đúng định dạng, thử tạo lại nhé.');
  }
  // A class comment is pasted elsewhere as-is, so never keep list markers even if the model slips one in.
  return out.text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-–—•*]\s+/, ''))
    .join('\n')
    .trim();
}

/** Nhận xét riêng từng học viên: ba phần. */
export async function requestFeedback(request: FeedbackRequest, teacher: TeacherTitle): Promise<FeedbackResponse> {
  const out = (await invokeFunction(request, teacher)) as Partial<FeedbackResponse> | null;
  if (!out || typeof out.strengths !== 'string' || typeof out.improvements !== 'string' || typeof out.advice !== 'string') {
    throw new Error('AI trả về kết quả không đúng định dạng, thử tạo lại nhé.');
  }
  return { strengths: out.strengths, improvements: out.improvements, advice: out.advice };
}
