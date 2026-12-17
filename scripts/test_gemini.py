4#!/usr/bin/env python3
"""
Thử gọi Gemini trực tiếp (không qua Supabase) để biết key, tên mô hình và cách
gọi có chạy được không — cùng kiểu yêu cầu mà Edge Function generate-feedback gửi.

Chỉ dùng thư viện chuẩn của Python, không cần cài gì thêm.

Cách dùng (PowerShell, trong thư mục Life_OS):

    $env:GEMINI_API_KEY = "dán-key-của-bạn-vào-đây"
    python scripts/test_gemini.py                  # gọi thử một nhận xét mẫu
    python scripts/test_gemini.py --thinking off   # so sánh tốc độ khi tắt/giảm "suy nghĩ" (low, medium, high, off, default)
    python scripts/test_gemini.py --big            # thử yêu cầu dài như "Nhận xét chung" của cả lớp
    python scripts/test_gemini.py --list           # liệt kê các mô hình dùng được với key này
    python scripts/test_gemini.py --model gemini-3.8-flash

Key chỉ được đọc từ biến môi trường GEMINI_API_KEY. Đừng ghi key vào file này
và đừng gửi nó vào chat.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

API = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-flash-lite-latest")

# Giống SYSTEM trong supabase/functions/generate-feedback/index.ts.
SYSTEM = """Bạn là giáo viên của một trung tâm dạy lập trình và robotics cho trẻ em, đang viết nhận xét gửi phụ huynh.

QUY TẮC VIẾT:
- Viết bằng tiếng Việt, giọng lịch sự, ấm áp, tích cực, phù hợp để phụ huynh đọc.
- Gọi là "học viên" (ngôi thứ ba). KHÔNG dùng tên riêng, KHÔNG dùng "con", "em", "bạn".
- Chỉ dùng thông tin được cung cấp. KHÔNG bịa sự kiện, tên dự án, tên bài hay con số.
- KHÔNG nhắc điểm số (ví dụ "4/5", "điểm 3"). Hãy diễn đạt bằng lời.
- KHÔNG dùng từ nặng nề hoặc chê thẳng như "kém", "lười", "tệ", "hay chơi game". Điểm yếu phải diễn đạt nhẹ nhàng, mang tính xây dựng, ví dụ "cần chú ý hơn khi…", "cần cải thiện thêm về…", "tăng cường…".
- Không dùng gạch đầu dòng, không đánh số, không markdown. Mỗi phần là một đoạn văn ngắn gọn (2–4 câu).

BA PHẦN BẮT BUỘC:
- "strengths" (Điểm mạnh): khả năng, ưu điểm, tiến bộ rõ rệt (chủ động, nhanh nhẹn, tích cực, áp dụng tốt…).
- "improvements" (Điểm cần cải thiện): kỹ năng chuyên môn hoặc sáng tạo, tư duy logic, giao tiếp còn cần rèn luyện. Nếu học viên không có điểm yếu rõ ràng, viết một hướng phát triển thêm.
- "advice" (Lời khuyên): gợi ý cụ thể, khả thi giúp học viên tiến bộ (làm thêm bài tập bổ sung, tìm hiểu thêm về…, rèn luyện thêm…).

ĐẦU RA: chỉ trả về MỘT đối tượng JSON hợp lệ, không thêm chữ nào khác, đúng dạng:
{"strengths": "...", "improvements": "...", "advice": "..."}"""

# Một yêu cầu mẫu, cùng nội dung mà app dựng cho một học viên robotics.
SAMPLE_USER = """Nhận xét cho MỘT học viên sau buổi học số 6 (Robotics).
Học viên đến lớp trễ trong buổi này (hãy nhắc nhẹ về việc đến lớp đúng giờ ở phần cải thiện hoặc lời khuyên).

Đánh giá của giáo viên theo từng tiêu chí (đã được giáo viên duyệt):
- Thái độ học tập: Học viên tập trung, nghiêm túc và hợp tác tốt với các bạn trong nhóm.
- Kỹ năng lắp ráp: Học viên lắp ráp nhanh, chính xác và hoàn thiện được mô hình đúng yêu cầu.
- Kỹ năng lập trình: Học viên nhớ được ít câu lệnh, cần hỗ trợ để điều khiển robot theo yêu cầu.
- Ý thức dọn dẹp: Học viên thu dọn được nhưng đôi lúc chưa đầy đủ hoặc chưa đúng vị trí."""


def class_prompt(students: int = 15) -> str:
    """Yêu cầu dài giống nút "Nhận xét chung": nhận xét của cả lớp gom lại."""
    comment = (
        "điểm mạnh — Học viên tập trung, hợp tác tốt với các bạn và lắp ráp mô hình nhanh, chính xác; "
        "cần cải thiện — Cần ghi nhớ thêm các câu lệnh để điều khiển robot linh hoạt hơn; "
        "lời khuyên — Khuyến khích luyện thêm các bài tập điều khiển robot tại nhà."
    )
    lines = [f"Học viên {i + 1}: {comment}" for i in range(students)]
    return "\n".join(
        [
            "Viết NHẬN XÉT CHUNG CHO CẢ LỚP sau buổi học số 6.",
            "Gom các điểm chung từ nhận xét từng học viên (không nêu tên, không so sánh học viên này với học viên khác, không nêu từng cá nhân).",
            f"Sĩ số: {students} học viên; {students - 2} đúng giờ, 1 đi trễ, 1 vắng.",
            "Thông tin quan trọng giáo viên bổ sung (hãy đưa vào nhận xét): cả lớp hôm nay làm bài kiểm tra giữa khóa.",
            "",
            "Mức độ chung của lớp theo tiêu chí (không nhắc con số):",
            "- Thái độ học tập: trung bình lớp 4.2/5",
            "- Kỹ năng lập trình: trung bình lớp 3.1/5",
            "",
            "Nhận xét đã có của từng học viên:",
            *lines,
            "",
            'Phần "strengths" nêu xu hướng tốt của cả lớp; "improvements" nêu điều cả lớp còn cần cải thiện; "advice" nêu hoạt động hoặc việc làm thêm cho cả lớp.',
        ]
    )


def get_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        sys.exit(
            "Chưa có biến môi trường GEMINI_API_KEY.\n"
            '  PowerShell:  $env:GEMINI_API_KEY = "key-của-bạn"\n'
            "Rồi chạy lại lệnh này trong cùng cửa sổ terminal."
        )
    return key


def http(method: str, url: str, key: str, body: dict | None = None) -> tuple[int, dict | str]:
    """Trả về (mã trạng thái, JSON đã đọc hoặc chữ thô nếu không phải JSON)."""
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            status, raw = response.status, response.read().decode("utf-8")
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read().decode("utf-8", errors="replace")
    except urllib.error.URLError as err:
        sys.exit(f"Không kết nối được tới Google: {err.reason}")
    try:
        return status, json.loads(raw)
    except json.JSONDecodeError:
        return status, raw


def list_models(key: str) -> None:
    status, payload = http("GET", f"{API}/models?pageSize=200", key)
    if status != 200 or not isinstance(payload, dict):
        sys.exit(f"Lỗi {status}: {payload}")
    names = sorted(
        m["name"].removeprefix("models/")
        for m in payload.get("models", [])
        if "generateContent" in m.get("supportedGenerationMethods", [])
    )
    print(f"{len(names)} mô hình dùng được với generateContent:\n")
    for name in names:
        print("  ", name)
    print("\nĐặt tên mô hình bằng --model <tên> hoặc secret GEMINI_MODEL.")


def generate(key: str, model: str, user_text: str = SAMPLE_USER, thinking: str = "off") -> None:
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM}]},
        "contents": [{"role": "user", "parts": [{"text": user_text}]}],
        "generationConfig": {"temperature": 0.6, "responseMimeType": "application/json"},
    }
    # "default" = không gửi gì, để mô hình tự quyết (hành vi trước đây, chậm).
    if thinking not in ("off", "default"):
        body["generationConfig"]["thinkingConfig"] = {"thinkingLevel": thinking}
    url = f"{API}/models/{model}:generateContent"

    # Giống Edge Function: 503/500 thử lại với thời gian chờ tăng dần.
    waits = [2, 5, 10]
    started = time.time()
    status, payload = http("POST", url, key, body)
    for i, wait in enumerate(waits):
        if status not in (503, 500) and not (status == 429 and i == 0):
            break
        print(f"  … lỗi {status}, chờ {wait}s rồi thử lại ({i + 1}/{len(waits)})")
        time.sleep(wait)
        status, payload = http("POST", url, key, body)
    elapsed = time.time() - started

    print(f"Suy nghĩ: {thinking}")
    print(f"Mô hình: {model}   Mã trạng thái: {status}   Thời gian: {elapsed:.1f}s   Độ dài yêu cầu: {len(user_text)} ký tự\n")
    if status != 200 or not isinstance(payload, dict):
        print("THẤT BẠI. Phản hồi của Google:")
        print(json.dumps(payload, ensure_ascii=False, indent=2) if isinstance(payload, dict) else payload)
        hints = {
            400: "Yêu cầu bị từ chối: kiểm tra tên mô hình, hoặc key chưa đúng.",
            403: "Key không có quyền hoặc dự án chưa bật API.",
            404: "Tên mô hình không còn dùng được — chạy với --list để xem tên hiện có.",
            429: "Hết hạn mức miễn phí tạm thời — chờ một lúc rồi thử lại.",
            503: "Google đang quá tải — chờ ít phút rồi thử lại.",
        }
        if status in hints:
            print("\nGợi ý:", hints[status])
        sys.exit(1)

    parts = payload.get("candidates", [{}])[0].get("content", {}).get("parts", [])
    text = "".join(p.get("text", "") for p in parts)
    if not text:
        reason = payload.get("promptFeedback", {}).get("blockReason") or payload.get("candidates", [{}])[0].get("finishReason")
        sys.exit(f"Gemini không trả nội dung (lý do: {reason}).")

    usage = payload.get("usageMetadata", {})
    print("Văn bản thô trả về:\n" + text + "\n")
    try:
        # Cách tách JSON giống Edge Function: lấy từ '{' đầu tới '}' cuối.
        parsed = json.loads(text[text.index("{") : text.rindex("}") + 1])
    except (ValueError, json.JSONDecodeError):
        sys.exit("KHÔNG ĐẠT: kết quả không phải JSON hợp lệ — Edge Function sẽ thử lại và có thể báo lỗi định dạng.")

    missing = [k for k in ("strengths", "improvements", "advice") if not str(parsed.get(k, "")).strip()]
    if missing:
        sys.exit(f"KHÔNG ĐẠT: thiếu phần {', '.join(missing)}.")

    print("ĐẠT — đủ ba phần:")
    print("  Điểm mạnh          :", parsed["strengths"])
    print("  Điểm cần cải thiện :", parsed["improvements"])
    print("  Lời khuyên         :", parsed["advice"])
    print(f"\nToken: vào {usage.get('promptTokenCount', '?')}, ra {usage.get('candidatesTokenCount', '?')}")


def main() -> None:
    # Cửa sổ Windows mặc định không in được tiếng Việt nếu không đặt lại.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Thử gọi Gemini như Edge Function generate-feedback.")
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"tên mô hình (mặc định {DEFAULT_MODEL})")
    parser.add_argument(
        "--thinking",
        default="off",
        choices=["low", "medium", "high", "off", "default"],
        help="mức suy nghĩ của mô hình (mặc định off, giống Edge Function)",
    )
    parser.add_argument("--big", action="store_true", help="thử yêu cầu dài (15 nhận xét học viên) như nút Nhận xét chung")
    parser.add_argument("--list", action="store_true", help="liệt kê các mô hình dùng được với key này")
    args = parser.parse_args()

    key = get_key()
    if args.list:
        list_models(key)
    else:
        generate(key, args.model, class_prompt() if args.big else SAMPLE_USER, args.thinking)


if __name__ == "__main__":
    main()
