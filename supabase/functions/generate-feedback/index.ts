// Edge Function: generate-feedback
//
// Nhận dữ liệu nhận xét đã được giáo viên duyệt (KHÔNG có họ tên học viên),
// nhờ Ollama Cloud viết lại thành nhận xét gửi phụ huynh gồm ba phần:
// Điểm mạnh / Điểm cần cải thiện / Lời khuyên.
//
// Nhà cung cấp AI chọn bằng secret (Supabase → Edge Functions → Secrets):
//   - Gemini (miễn phí qua Google AI Studio): đặt `GEMINI_API_KEY`.
//       Tùy chọn `GEMINI_MODEL` (mặc định gemini-flash-lite-latest).
//       Tùy chọn `GEMINI_THINKING` = off (mặc định) | low | medium | high — mức "suy nghĩ" của mô hình.
//       Viết lại nhận xét không cần suy luận sâu; mức cao làm mỗi lần gọi chậm hàng chục giây.
//   - Ollama Cloud: đặt `OLLAMA_API_KEY`. Tùy chọn `OLLAMA_MODEL` (mặc định gpt-oss:120b), `OLLAMA_HOST`.
//   - Nhiều API dự phòng (thử theo thứ tự: các khóa Gemini → Groq → OpenRouter → Ollama → mô hình Gemini phụ):
//       `GEMINI_API_KEYS` (nhiều khóa, cách nhau dấu phẩy), `GROQ_API_KEY` (+`GROQ_MODEL`),
//       `OPENROUTER_API_KEY` (+`OPENROUTER_MODEL`), `OLLAMA_API_KEY`.
//   - `AI_PROVIDER` = "gemini" | "ollama" để ép một nhà cung cấp. Không đặt thì tự chọn:
//     có GEMINI_API_KEY → Gemini, còn lại → Ollama.
//
// Hàm này giữ nguyên "verify JWT" mặc định: chỉ người đã đăng nhập mới gọi được.

// deno-lint-ignore-file no-explicit-any

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BODY_BYTES = 80_000;
const MAX_COMMENTS = 60;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

const SYSTEM = `Bạn là một giáo viên có kinh nghiệm trong việc đánh giá và nhận xét học viên ở các lớp lập trình và Robotics cho trẻ em. Nhiệm vụ của bạn là chuyển các thông tin đánh giá do giáo viên cung cấp thành những đoạn nhận xét hoàn chỉnh, tự nhiên, chuyên nghiệp và mang tính xây dựng, gửi cho phụ huynh.

1. VĂN PHONG CHUNG
- Tiếng Việt tự nhiên, mạch lạc, gần gũi nhưng vẫn chuyên nghiệp như chính giáo viên đang viết tay. Mềm mại, tinh tế, có sự quan sát thực tế; không viết kiểu liệt kê dữ liệu hay ghép ý máy móc.
- Câu có cấu trúc rõ, các ý liên kết chặt chẽ, chuyển ý tự nhiên. Không hoa mỹ, sáo rỗng, cường điệu hay như quảng cáo. Không câu dài dòng, lặp ý hay nhồi nhiều từ đồng nghĩa trong một câu.
- Không viết giọng AI: tránh mở đầu rập khuôn, tránh những cụm cứng nhắc như "duy trì sự chú ý tập trung", "các câu lệnh chưa được ghi nhớ nhiều", "thao tác lắp ráp diễn ra chậm". Hãy viết như người thật quan sát lớp: "chủ động thu dọn linh kiện", "thao tác còn chậm và đôi lúc chưa chính xác".
- KHÔNG nhắc số thứ tự buổi học (không viết "buổi 3", "buổi học số 4"). Chỉ nói "trong buổi học hôm nay" hoặc đi thẳng vào nhận xét; không cần lúc nào cũng mở đầu bằng cụm đó.
- KHÔNG nhắc điểm số (như "4/5", "điểm 3"). TUYỆT ĐỐI không dùng từ chỉ mức độ/xếp loại như "tốt", "khá tốt", "khá", "trung bình", "giỏi", "xuất sắc", "yếu", "kém". Dữ liệu giáo viên cung cấp có thể chứa chính các từ đó: đừng chép lại, hãy diễn đạt thành văn bằng việc bạn nhỏ đã làm gì, làm như thế nào, còn cần thêm gì (ví dụ thay "tập trung khá" bằng "theo kịp phần lớn hướng dẫn, thỉnh thoảng cần được nhắc để quay lại bài").
- Tránh cụm gượng gạo, nghe như máy viết: "hoàn thành dứt điểm", "duy trì sự chú ý tập trung", "đảm bảo hoàn thành". Dùng cách nói thường ngày của giáo viên, ví dụ "hoàn thành đầy đủ", "làm xong các bài tập".

2. CÁCH GỌI HỌC VIÊN
- Nhắc tên riêng (ký hiệu {{TEN}}) chỉ 1–2 lần trong cả nhận xét: ở một câu tự nhiên trong phần Điểm mạnh (không nhất thiết là câu đầu) và, nếu thật cần, một lần nữa ở phần sau. Từ đó trở đi gọi là "bạn" hoặc lược chủ ngữ khi ngữ cảnh đã rõ. Không lặp tên ở các câu liền nhau.
- KHÔNG BAO GIỜ viết "bạn {{TEN}}" liền nhau; dùng "{{TEN}}" hoặc "bạn", không ghép cả hai. KHÔNG dùng "con", "em".
- Gọi bằng "bạn", KHÔNG dùng chữ "học viên" để chỉ chính bạn đó. Nếu viết cho cả lớp thì dùng "cả lớp" hoặc "các bạn", không dùng "các học viên".

3. QUY TẮC LỰA CHỌN TỪ NGỮ THEO ĐỐI TƯỢNG HỌC VIÊN
- Đối tượng nhận xét là trẻ em đang theo học lập trình và Robotics. Dùng ngôn ngữ gần gũi, dễ hiểu, phù hợp lứa tuổi nhưng vẫn giữ sự chuyên nghiệp của giáo viên.
- Ưu tiên từ quen thuộc trong giao tiếp và giảng dạy trẻ em. Hạn chế thuật ngữ kỹ thuật chuyên sâu, từ học thuật hoặc cách nói quá trang trọng.
- Dùng cách diễn đạt đơn giản, dễ hình dung. Ví dụ: "các bộ phận của mô hình" thay cho "chi tiết cơ khí"; "hình hướng dẫn lắp ráp" thay cho "bản vẽ kỹ thuật"; "điều khiển robot" thay cho "vận hành hệ thống robot".
- Với lập trình, vẫn dùng các thuật ngữ cơ bản các bạn đang học: câu lệnh, lập trình, chương trình, điều khiển robot, bài tập lập trình.
- Không dùng từ phức tạp để nhận xét trông có vẻ chuyên nghiệp. Ưu tiên cách nói tự nhiên, rõ nghĩa, đúng với hoạt động thực tế trên lớp.
- Luôn đặt mình vào vị trí giáo viên đang nói với phụ huynh về quá trình học của một đứa trẻ: phụ huynh phải dễ hiểu con đã làm tốt điều gì và cần cải thiện điều gì.

4. ĐIỂM MẠNH
- Mô tả ưu điểm bằng hành vi, biểu hiện, kết quả thực tế được cung cấp; không chỉ liệt kê tính từ mà đặt vào ngữ cảnh. Có thể gộp các ưu điểm liên quan thành một đoạn thống nhất. Tích cực nhưng không khen vượt quá dữ liệu.

5. ĐIỂM CẦN CẢI THIỆN
- Giọng góp ý, định hướng, không phê bình hay tiêu cực. Nêu rõ biểu hiện cụ thể và ảnh hưởng đến việc học nếu có dữ liệu. Có thể dùng: "vẫn cần cải thiện", "chưa thực sự thành thạo", "cần thêm thời gian làm quen", "đôi lúc cần sự hỗ trợ từ thầy/cô".
- Không dùng từ phán xét như "kém", "yếu", "lười biếng", "không có khả năng", "tệ", "hay chơi game". Không biến một hạn chế nhỏ thành vấn đề nghiêm trọng. Nếu không có điểm yếu rõ ràng, nêu một hướng phát triển thêm.

6. LỜI KHUYÊN
- Liên quan trực tiếp đến điểm cần cải thiện đã nêu, là hành động cụ thể làm được trong lớp hoặc ở nhà, giọng khuyến khích và đồng hành. Chỉ nhắc sự hỗ trợ của gia đình khi thật sự phù hợp. Không khuyên chung chung, không chép lại phần cải thiện.

7. LIÊN KẾT VÀ TRÁNH LẶP
- Dùng từ nối linh hoạt ("Bên cạnh đó", "Ngoài ra", "Tuy nhiên", "Đối với phần…", "Trong quá trình…"), không lạm dụng một từ nối nhiều lần.
- Hạn chế lặp các từ "thể hiện", "cho thấy", "có thể", "cần cố gắng", "rèn luyện thêm". Không lặp một ý ở cả ba phần. Câu ngắn gọn, mỗi câu một ý chính, đọc lên phải trôi như lời giáo viên nói với phụ huynh.
- Mỗi lần viết phải là văn bản MỚI. Nếu được cung cấp nhận xét các buổi trước hoặc nhận xét đã viết cho các bạn khác, không lặp lại nguyên văn câu hay cụm từ trong đó: đổi cách mở đầu, cấu trúc câu, từ vựng, dù dữ liệu giống nhau. Hai bạn có điểm giống nhau vẫn phải được viết bằng hai cách diễn đạt khác nhau.
- Khi có thông tin so với buổi trước (tốt hơn, giữ nguyên, kém đi), hãy thể hiện sự thay đổi tự nhiên, ví dụ "hôm nay bạn tập trung hơn hẳn", "bạn thao tác chưa nhanh như buổi trước". Không nhắc con số hay tên mức điểm.
- Không viết số thứ tự buổi như "buổi 1", "buổi số 2", "buổi thứ 3". Chỉ dùng "trong buổi học hôm nay", "hôm nay", hoặc bỏ hẳn cụm chỉ buổi học.

8. TÍNH CHÍNH XÁC
- Chỉ dùng thông tin được cung cấp. Không bịa sự kiện, tên dự án, tên bài, con số; không tự suy diễn năng lực, thái độ, nguyên nhân hay hoàn cảnh. Phân biệt việc học viên tự làm với việc làm được nhờ giáo viên hướng dẫn.

9. CẤU TRÚC
Ba phần "strengths" (Điểm mạnh), "improvements" (Điểm cần cải thiện), "advice" (Lời khuyên). Mỗi phần là một đoạn văn liền mạch 2–4 câu, không gạch đầu dòng, không đánh số, không markdown.

Không có văn bản mẫu: mỗi nhận xét phải được viết từ chính dữ liệu của bạn nhỏ đó. Nếu yêu cầu có mục "GỢI Ý CÁCH VIẾT RIÊNG", hãy làm đúng theo đó để mỗi bạn một cấu trúc, một cách mở đầu khác nhau. Lời khuyên phải bám vào việc cụ thể của chính bạn đó, không dùng lại lời khuyên chung chung như "luyện tập thêm ở nhà".

Trước khi trả lời, tự kiểm tra: câu văn có tự nhiên như giáo viên viết không; có lặp tên, lặp từ, lặp ý không; có từ cứng nhắc, sáo rỗng không; có vượt quá thông tin giáo viên cung cấp không; lời khuyên có giải quyết đúng điểm cần cải thiện không. Chỉ trả về nội dung nhận xét, không giải thích.

ĐẦU RA: chỉ trả về MỘT đối tượng JSON hợp lệ, không thêm chữ nào khác, đúng dạng:
{"strengths": "...", "improvements": "...", "advice": "..."}`;

// Bài tập về nhà: phụ huynh khó hiểu "bao nhiêu bài" vì mỗi buổi lúc 1 lúc 2 bài, nên chỉ nói ít/nhiều;
// chỉ khi nộp quá ít mới nêu số lượng kèm số buổi cho minh bạch.
function homeworkLine(hw: any): string {
  if (!hw) return '';
  const redo = hw.redo > 0 ? ' Có bài cần làm lại theo góp ý của giáo viên.' : '';
  const total = hw.sessionsTotal ?? 0;
  const done = hw.sessionsDone ?? 0;
  switch (hw.level) {
    case 'full':
      return `Bài tập về nhà: nộp đầy đủ ở mọi buổi. Diễn đạt bằng lời, không nêu số bài hay phần trăm.${redo}`;
    case 'most':
      return `Bài tập về nhà: nộp phần lớn, chỉ thiếu một vài bài. Diễn đạt bằng lời, không nêu số bài hay phần trăm.${redo}`;
    case 'half':
      return `Bài tập về nhà: mới nộp được khoảng một nửa. Diễn đạt bằng lời, không nêu số bài hay phần trăm.${redo}`;
    case 'few':
      return `Bài tập về nhà: nộp còn ít. Diễn đạt bằng lời, không nêu số bài hay phần trăm.${redo}`;
    default: {
      const list = Array.isArray(hw.doneSessions) ? hw.doneSessions : [];
      const detail =
        done === 0
          ? `chưa nộp bài tập của buổi nào trong ${total} buổi đã giao`
          : `chỉ nộp bài tập của ${done}/${total} buổi đã giao (buổi ${list.join(', ')})`;
      return `Bài tập về nhà: nộp rất ít. Hãy nói rõ để phụ huynh nắm: ${detail}. Nêu số buổi như vậy, không nêu số bài hay phần trăm.${redo}`;
    }
  }
}

function previousBlock(previous: any): string[] {
  if (!Array.isArray(previous) || previous.length === 0) return [];
  return [
    '',
    'NHẬN XÉT ĐÃ VIẾT Ở CÁC BUỔI TRƯỚC (mới nhất trước), dùng làm ngữ cảnh:',
    ...previous.slice(0, 5).map(
      (p: any, i: number) =>
        `${i === 0 ? 'Gần nhất' : `Cách đó ${i} buổi`} — ` +
        [
          p.strengths && `Điểm mạnh: ${p.strengths}`,
          p.improvements && `Cần cải thiện: ${p.improvements}`,
          p.advice && `Lời khuyên: ${p.advice}`,
        ]
          .filter(Boolean)
          .join(' | ')
    ),
    'Cách dùng: (1) KHÔNG chép lại câu chữ, cấu trúc hay lời khuyên đã dùng — viết khác hẳn. (2) Tiếp nối: nếu điểm cần cải thiện hoặc lời khuyên trước đó nay đã có tiến bộ (theo đánh giá hôm nay), ghi nhận sự tiến bộ đó bằng lời tự nhiên; nếu vẫn còn, nói rõ là còn đang rèn và đưa bước tiếp theo MỚI thay vì lặp lại lời khuyên cũ. (3) Điểm mạnh đã khen nhiều lần thì chỉ nhắc ngắn, ưu tiên điều mới hoặc điều đang tiến bộ. (4) Không nhắc "buổi trước" quá nhiều lần và không nhắc số thứ tự buổi.',
  ];
}

function teacherLine(teacher: unknown): string {
  if (teacher !== 'thầy' && teacher !== 'cô') return '';
  const other = teacher === 'thầy' ? 'cô' : 'thầy';
  return `Giáo viên của lớp là "${teacher}": mỗi khi nhắc đến giáo viên hãy dùng "${teacher}" (ví dụ "theo hướng dẫn của ${teacher}"), KHÔNG dùng "${other}" và không dùng cụm "thầy cô".`;
}

function buildUserPrompt(req: any): string | null {
  const body = buildBody(req);
  const t = teacherLine(req?.teacher);
  const format =
    req?.mode === 'class'
      ? 'ĐỊNH DẠNG ĐẦU RA CHO YÊU CẦU NÀY (thay cho ba phần ở trên): viết thành 4–6 đoạn ngắn, mỗi đoạn một dòng dài 1–2 câu, KHÔNG gạch đầu dòng, KHÔNG đánh số, không ký hiệu đầu dòng, không tiêu đề, không tên riêng (người đọc sẽ sao chép nguyên văn sang nơi khác). Thứ tự: điểm nổi bật của cả lớp, điều cần rèn thêm, rồi việc nên làm tiếp. Các đoạn ngăn cách bằng ký tự xuống dòng (\\n) trong chuỗi JSON. Trả về đúng dạng JSON: {"text": "đoạn 1\\nđoạn 2"}'
      : '';
  const subject =
    typeof req?.subject === 'string' && req.subject
      ? `Môn học của lớp: ${req.subject}. Chỉ viết về nội dung của môn này. TUYỆT ĐỐI không nhắc đến môn khác${
          req.subject === 'Lập trình' ? ' (không nói về robot, mạch điện, động cơ, cảm biến, lắp ráp mô hình)' : ' (không nói về viết mã, Scratch, game, ứng dụng, thuật toán thuần phần mềm)'
        }, kể cả khi dữ liệu có từ ngữ gần giống.`
      : '';
  const call =
    req?.mode === 'class'
      ? ''
      : 'Cách gọi: nhắc tên bằng ký hiệu {{TEN}} (hệ thống thay bằng tên thật) đúng 1–2 lần trong cả nhận xét, ở vị trí tự nhiên trong phần Điểm mạnh; sau đó gọi là "bạn" hoặc lược chủ ngữ. Không viết "bạn {{TEN}}" liền nhau, không dùng chữ "học viên". Không tự bịa tên khác.';
  return body ? [body, subject, call, t, format].filter(Boolean).join('\n\n') : body;
}

/** Buổi demo: cả quá trình học chỉ để bổ sung vào phần quá trình, không thay cho đánh giá phần trình bày hôm nay. */
function courseBackground(course: any): string[] {
  const a = course.attendance ?? { present: 0, late: 0, absent: 0 };
  const crit = (course.criteria ?? []).map((c: any) => {
    const trend = c.last > c.first ? 'có tiến bộ' : c.last < c.first ? 'có phần đi xuống' : 'ổn định';
    return `- ${c.label}: mức trung bình ${c.average}/5 qua ${c.sessions} buổi, xu hướng ${trend}`;
  });
  const hl = (course.highlights ?? []).map(
    (h: any) =>
      `Một buổi trước đó: điểm mạnh — ${h.strengths || '(không có)'}; cần cải thiện — ${h.improvements || '(không có)'}`
  );
  return [
    '',
    'QUÁ TRÌNH HỌC CẢ KHÓA (chỉ để bổ sung một hai câu về quá trình tiến bộ; phần chính vẫn là đánh giá buổi demo ở trên; không nhắc con số):',
    `Chuyên cần: ${a.present} buổi đúng giờ, ${a.late} buổi đi trễ, ${a.absent} buổi vắng trên ${course.totalSessions} buổi.`,
    ...crit,
    ...hl,
  ];
}

const pickOne = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/**
 * Mỗi lần gọi bốc ngẫu nhiên một "khuôn" khác nhau (cách mở đầu, tiêu chí nói trước, độ dài, kiểu lời khuyên).
 * Chỉ dặn "đừng lặp" thì mô hình nhẹ vẫn rơi về cùng một lối viết; ép một khuôn cụ thể thì mỗi bạn một khác.
 */
function styleHint(criteria: any[]): string {
  const opening = pickOne([
    'Phần Điểm mạnh mở đầu bằng một việc cụ thể bạn đã làm được (không mở bằng "Trong buổi học hôm nay").',
    'Phần Điểm mạnh mở đầu bằng sự thay đổi hoặc tiến bộ của bạn nếu có dữ liệu, không thì bằng thái độ học.',
    'Phần Điểm mạnh mở đầu bằng "Hôm nay" hoặc một cụm chỉ thời gian khác, rồi mới nói việc bạn làm.',
    'Phần Điểm mạnh mở đầu thẳng bằng tên riêng {{TEN}} kèm một hành động cụ thể.',
    'Phần Điểm mạnh mở đầu bằng cảm nhận của giáo viên khi quan sát bạn trong lớp (ví dụ "Thầy/cô ghi nhận...", dùng đúng cách xưng hô giáo viên đã cho).',
  ]);
  const labels = criteria.map((c: any) => c?.label).filter(Boolean);
  const lead = labels.length > 1 ? `Trong Điểm mạnh, nói về tiêu chí "${pickOne(labels)}" trước.` : '';
  const shape = pickOne([
    'Điểm mạnh 3 câu, Điểm cần cải thiện 2 câu, Lời khuyên 2 câu.',
    'Điểm mạnh 2 câu, Điểm cần cải thiện 3 câu, Lời khuyên 2 câu.',
    'Điểm mạnh 2 câu, Điểm cần cải thiện 2 câu, Lời khuyên 3 câu.',
    'Mỗi phần 3 câu, câu ngắn gọn.',
  ]);
  const advice = pickOne([
    'Lời khuyên là một việc nhỏ làm ngay trong lớp ở buổi sau.',
    'Lời khuyên là một cách luyện ngắn ở nhà, nói cụ thể làm gì (không viết chung chung "luyện tập thêm").',
    'Lời khuyên là một mục tiêu nhỏ cho buổi tới kèm cách giáo viên sẽ hỗ trợ.',
    'Lời khuyên là cách phụ huynh động viên bạn, đúng với điểm còn thiếu.',
  ]);
  const joiner = pickOne(['Bên cạnh đó', 'Ngoài ra', 'Đồng thời', 'Một điểm đáng khen nữa là', 'Hơn nữa', 'Không chỉ vậy']);
  return [
    'GỢI Ý CÁCH VIẾT RIÊNG cho lần này (làm đúng theo, để nhận xét khác hẳn các bạn khác và các buổi trước):',
    `- ${opening}`,
    lead && `- ${lead}`,
    `- Độ dài: ${shape}`,
    `- ${advice}`,
    `- Nếu cần từ nối trong Điểm mạnh, dùng "${joiner}" thay vì các từ nối quen thuộc khác.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildBody(req: any): string | null {
  if (req.mode === 'student') {
    const changeText: Record<string, string> = {
      better: ' (so với buổi trước: có tiến bộ)',
      worse: ' (so với buổi trước: chưa bằng)',
      same: ' (so với buổi trước: giữ nguyên)',
    };
    const lines = (req.criteria ?? []).map((c: any) => `- ${c.label}: ${c.note}${changeText[c.change] ?? ''}`);
    const siblings = Array.isArray(req.siblings) && req.siblings.length
      ? [
          '',
          'Câu đầu của từng phần trong nhận xét đã viết cho các bạn khác trong lớp hôm nay (CHỈ để tránh trùng: không dùng lại cách mở đầu, cấu trúc, cụm từ hay kiểu lời khuyên của họ; bạn này phải có cách viết riêng):',
          ...req.siblings.slice(0, 8).map((s: any, i: number) => `Bạn khác ${i + 1}: ${String(s).slice(0, 420)}`),
        ]
      : [];
    const demo =req.course ? courseBackground(req.course) : [];
    return [
      req.course !== undefined || /demo/i.test(String(req.kindLabel ?? ''))
        ? `Nhận xét cho MỘT học viên về BUỔI DEMO cuối khóa (${req.kindLabel}): bạn lên trình bày sản phẩm của mình. Nội dung chính là phần thể hiện hôm nay; không nhắc số thứ tự buổi.`
        : `Nhận xét cho MỘT học viên về buổi học hôm nay (${req.kindLabel}). Không nhắc số thứ tự buổi.`,
      req.late ? 'Học viên đến lớp trễ trong buổi này (hãy nhắc nhẹ về việc đến lớp đúng giờ ở phần cải thiện hoặc lời khuyên).' : '',
      '',
      'Đánh giá của giáo viên theo từng tiêu chí (đã được giáo viên duyệt):',
      ...lines,
      homeworkLine(req.homework),
      req.homeworkOff
        ? 'Giáo viên chọn KHÔNG nhắc bài tập về nhà trong nhận xét này: không viết gì về bài tập về nhà, việc nộp bài hay làm bài ở nhà, ở bất kỳ phần nào (kể cả lời khuyên).'
        : '',
      // Final-product sessions carry no homework record: only the form's own criterion says whether the product was worked on at home.
      !req.homework && (req.criteria ?? []).some((c: any) => /ở nhà|tại nhà/i.test(String(c.label)))
        ? 'Việc làm sản phẩm ở nhà trong tuần chỉ dựa vào đúng tiêu chí có chữ "nhà" ở trên do giáo viên đánh giá. Không nhắc đến bảng bài tập, số bài hay số buổi nộp.'
        : '',
      ...demo,
      ...previousBlock(req.previous),
      ...siblings,
      '',
      styleHint(req.criteria ?? []),
    ]
      .filter((l) => l !== '')
      .join('\n');
  }

  if (req.mode === 'course') {
    const a = req.attendance ?? { present: 0, late: 0, absent: 0 };
    const crit = (req.criteria ?? []).map((c: any) => {
      const trend = c.last > c.first ? 'có tiến bộ' : c.last < c.first ? 'có phần đi xuống' : 'ổn định';
      return `- ${c.label}: mức trung bình ${c.average}/5 qua ${c.sessions} buổi, xu hướng ${trend}`;
    });
    const hl = (req.highlights ?? []).map(
      (h: any) =>
        `Buổi ${h.sessionNumber}${h.milestone ? ` (${h.milestone})` : ''}: điểm mạnh — ${h.strengths || '(không có)'}; cần cải thiện — ${h.improvements || '(không có)'}; lời khuyên — ${h.advice || '(không có)'}`
    );
    return [
      `Viết NHẬN XÉT TỔNG KẾT KHÓA HỌC cho MỘT học viên (${(req.kindLabels ?? []).join(', ')}), dựa trên toàn bộ quá trình học.`,
      `Chuyên cần: ${a.present} buổi đúng giờ, ${a.late} buổi đi trễ, ${a.absent} buổi vắng trên ${req.totalSessions} buổi. (Nếu đi học đầy đủ và đúng giờ thì ghi nhận ở phần điểm mạnh.)`,
      '',
      'Tổng hợp các tiêu chí qua cả khóa (chỉ để bạn nắm xu hướng, không nhắc con số):',
      ...crit,
      '',
      hl.length ? 'Nhận xét của một số buổi tiêu biểu:' : '',
      ...hl,
      homeworkLine(req.homework),
      '',
      'Hãy nêu bức tranh chung của cả khóa: sự tiến bộ theo thời gian, thế mạnh nổi bật, điều cần rèn luyện tiếp và định hướng học tiếp.',
    ]
      .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
      .join('\n');
  }

  if (req.mode === 'class') {
    const h = req.headcount ?? { enrolled: 0, present: 0, late: 0, absent: 0 };
    const lvl: Record<string, string> = { better: ', tốt hơn buổi trước', worse: ', kém hơn buổi trước', same: ', giống buổi trước' };
    const avgs = (req.averages ?? []).map((a: any) => `- ${a.label}: trung bình lớp ${a.average}/5${lvl[a.change] ?? ''}`);
    const comments = (req.comments ?? []).slice(0, MAX_COMMENTS).map(
      (c: any, i: number) =>
        `Học viên ${i + 1}: điểm mạnh — ${c.strengths || '(không có)'}; cần cải thiện — ${c.improvements || '(không có)'}; lời khuyên — ${c.advice || '(không có)'}`
    );
    const scope =
      req.scope === 'course'
        ? 'Viết NHẬN XÉT CHUNG CHO CẢ LỚP về toàn bộ khóa học (buổi tổng kết).'
        : 'Viết NHẬN XÉT CHUNG CHO CẢ LỚP về buổi học hôm nay (không nhắc số thứ tự buổi).';
    return [
      scope,
      'Gom các điểm chung từ nhận xét từng học viên (không nêu tên, không so sánh học viên này với học viên khác, không nêu từng cá nhân).',
      `Sĩ số: ${h.enrolled} học viên; ${h.present} đúng giờ, ${h.late} đi trễ, ${h.absent} vắng.`,
      req.teacherNote ? `Thông tin quan trọng giáo viên bổ sung (hãy đưa vào nhận xét): ${req.teacherNote}` : '',
      '',
      avgs.length ? 'Mức độ chung của lớp theo tiêu chí (không nhắc con số):' : '',
      ...avgs,
      '',
      'Nhận xét đã có của từng học viên:',
      ...comments,
      '',
      ...previousBlock(req.previous),
      'Phần "strengths" nêu xu hướng tốt của cả lớp; "improvements" nêu điều cả lớp còn cần cải thiện; "advice" nêu hoạt động hoặc việc làm thêm cho cả lớp. Dùng "cả lớp" hoặc "các học viên" thay cho "học viên".',
    ]
      .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
      .join('\n');
  }
  return null;
}

/** Lấy đối tượng JSON đầu tiên trong chữ trả về (mô hình đôi khi bọc trong ```json). */
function parseOutput(raw: string, mode?: string): Record<string, string> | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const o = JSON.parse(raw.slice(start, end + 1));
    const pick = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    if (mode === 'class') {
      const text = pick(o.text);
      return text ? { text } : null;
    }
    const out = { strengths: pick(o.strengths), improvements: pick(o.improvements), advice: pick(o.advice) };
    return out.strengths && out.improvements && out.advice ? out : null;
  } catch {
    return null;
  }
}

/** Từ xếp loại và cụm gượng gạo bị cấm: gặp thì viết lại một lần. */
const BANNED = ['trung bình', 'khá tốt', 'khá', 'tốt', 'giỏi', 'xuất sắc', 'yếu', 'kém', 'dứt điểm', 'học viên', 'buổi\\s*(?:học\\s*)?(?:thứ\\s*|số\\s*)?\\d+'];
function findBanned(text: string): string | null {
  for (const w of BANNED) {
    if (new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'iu').test(text)) return w;
  }
  return null;
}

// ---- Kiểm tra trùng lặp bằng mã (không tin vào việc mô hình tự tránh) --------------------------------------------
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

function shingles(words: string[], n = 3): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(' '));
  return out;
}

/** Tỷ lệ chồng lấn (0–1) của hai tập, tính theo tập nhỏ hơn: chép một đoạn của văn bản kia cũng bị bắt. */
function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const x of a) if (b.has(x)) common++;
  return common / Math.min(a.size, b.size);
}

const sentencesOf = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^(Điểm mạnh|Cần cải thiện|Lời khuyên|Bạn khác \d+)\s*:\s*/i, '').trim())
    .filter((s) => wordsOf(s).length >= 5);

type Similarity = { score: number; repeated: string[] };

/**
 * So bản vừa viết với nhận xét các buổi trước (`previous`) và của các bạn khác hôm nay (`siblings`).
 * Một câu gần giống một câu cũ (chồng lấn ≥ 70% cụm ba từ), hoặc cả văn bản chồng lấn ≥ 30%, là trùng.
 */
function similarityToHistory(output: Record<string, string>, req: any): Similarity {
  const olds: string[] = [];
  for (const p of Array.isArray(req?.previous) ? req.previous : []) olds.push(...[p?.strengths, p?.improvements, p?.advice].map((t) => String(t ?? '')));
  for (const s of Array.isArray(req?.siblings) ? req.siblings : []) olds.push(String(s));
  const oldSentences = olds.flatMap(sentencesOf).map((s) => shingles(wordsOf(s)));
  const oldWhole = olds.filter((t) => t.trim()).map((t) => shingles(wordsOf(t)));
  let score = 0;
  const repeated: string[] = [];
  for (const part of Object.values(output)) {
    for (const sentence of sentencesOf(part)) {
      const sh = shingles(wordsOf(sentence));
      const worst = Math.max(0, ...oldSentences.map((o) => overlap(sh, o)));
      if (worst >= 0.7) repeated.push(sentence);
      score = Math.max(score, worst);
    }
  }
  const whole = shingles(wordsOf(Object.values(output).join(' ')));
  const wholeScore = Math.max(0, ...oldWhole.map((o) => overlap(whole, o)));
  return { score: Math.max(score, wholeScore), repeated: wholeScore >= 0.3 && repeated.length === 0 ? ['(nhiều cụm từ trùng với nhận xét cũ)'] : repeated };
}

const isRepeat = (s: Similarity) => s.repeated.length > 0;

/** `kind` tells the key bookkeeping why a Gemini key failed: out for the day, rate-limited for a minute, or refused. */
type AskResult = { ok: true; text: string } | { ok: false; status: number; error: string; kind?: 'quota-day' | 'quota-min' | 'invalid' };

function pickProvider(): 'gemini' | 'ollama' {
  const forced = Deno.env.get('AI_PROVIDER');
  if (forced === 'gemini' || forced === 'ollama') return forced;
  return Deno.env.get('GEMINI_API_KEY') ? 'gemini' : 'ollama';
}

// GEMINI_MODEL là một tên mô hình (mặc định gemini-flash-lite-latest). Chỉ khi bạn tự ghi nhiều tên cách nhau
// bằng dấu phẩy thì các tên sau mới được dùng làm dự phòng.
function geminiModels(): string[] {
  const configured = (Deno.env.get('GEMINI_MODEL') ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  // Một mô hình duy nhất: dự phòng chỉ bằng cách đổi khóa/nhà cung cấp, trừ khi GEMINI_MODEL liệt kê thêm.
  return configured.length ? configured : ['gemini-flash-lite-latest'];
}

/** Khóa Gemini: GEMINI_API_KEY và/hoặc GEMINI_API_KEYS (nhiều khóa cách nhau bằng dấu phẩy hoặc xuống dòng). */
function geminiKeys(): string[] {
  const all = [Deno.env.get('GEMINI_API_KEY') ?? '', ...(Deno.env.get('GEMINI_API_KEYS') ?? '').split(/[,\s]+/)].map((k) => k.trim()).filter(Boolean);
  return [...new Set(all)];
}

// ---- Khóa do người dùng tự quản lý (bảng ai_api_keys) -------------------------------------------------------
// Khóa nằm trong DB, trình duyệt chỉ thấy bản che (…abcd) và trạng thái; hàm này đọc khóa bằng service role
// theo user_id của người gọi và ghi lại trạng thái (còn dùng được / hết hạn mức đến lúc nào / không hợp lệ).

type StoredKey = { id: string; label: string; hint: string; api_key: string; status: string; exhausted_until: string | null };
type KeyContext = { userId: string; keys: StoredKey[] };

function restHeaders(): Record<string, string> | null {
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!service || !Deno.env.get('SUPABASE_URL')) return null;
  return { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };
}

async function loadKeyContext(authHeader: string | null): Promise<KeyContext | null> {
  const headers = restHeaders();
  const url = Deno.env.get('SUPABASE_URL');
  if (!headers || !url || !authHeader) return null;
  try {
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: headers.apikey!, Authorization: authHeader }, signal: AbortSignal.timeout(8000) });
    if (!who.ok) return null;
    const userId = (await who.json())?.id;
    if (typeof userId !== 'string') return null;
    const rows = await fetch(
      `${url}/rest/v1/ai_api_keys?user_id=eq.${userId}&select=id,label,hint,api_key,status,exhausted_until&order=created_at.asc`,
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!rows.ok) return null;
    return { userId, keys: (await rows.json()) as StoredKey[] };
  } catch {
    return null;
  }
}

async function patchKey(ctx: KeyContext, id: string, patch: Record<string, unknown>): Promise<void> {
  const headers = restHeaders();
  const url = Deno.env.get('SUPABASE_URL');
  if (!headers || !url) return;
  try {
    await fetch(`${url}/rest/v1/ai_api_keys?id=eq.${id}&user_id=eq.${ctx.userId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    /* bookkeeping only: never fail a comment because the status could not be saved */
  }
}

/** The next midnight in US Pacific time, when Gemini's daily free quota resets. */
function nextQuotaReset(now = Date.now()): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(now));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const offset = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(now / 1000) * 1000;
  return new Date(Date.UTC(n('year'), n('month') - 1, n('day') + 1, 0, 0, 0) - offset);
}

/** Records what happened to a stored key so the app can show which ones are full. */
async function recordKeyResult(ctx: KeyContext, id: string, result: AskResult): Promise<void> {
  const now = new Date();
  let patch: Record<string, unknown> | null = null;
  if (result.ok) patch = { status: 'active', exhausted_until: null, last_error: null, last_used_at: now.toISOString() };
  else if (result.kind === 'quota-day') patch = { status: 'exhausted', exhausted_until: nextQuotaReset().toISOString(), last_error: result.error };
  else if (result.kind === 'quota-min') patch = { status: 'exhausted', exhausted_until: new Date(now.getTime() + 75_000).toISOString(), last_error: result.error };
  else if (result.kind === 'invalid') patch = { status: 'invalid', exhausted_until: null, last_error: result.error };
  if (!patch) return;
  // Keep this request's own view current so a second attempt does not retry a key that just ran out.
  const mine = ctx.keys.find((k) => k.id === id);
  if (mine) {
    mine.status = String(patch.status);
    mine.exhausted_until = (patch.exhausted_until as string | null) ?? null;
  }
  await patchKey(ctx, id, patch);
}

type Attempt = { label: string; keyId?: string; run: () => Promise<AskResult> };

/**
 * Thứ tự thử: khóa Gemini do người dùng thêm trong app (bỏ qua khóa đang hết hạn mức hoặc không hợp lệ),
 * rồi khóa cài sẵn trong Secrets, rồi các nhà cung cấp khác nếu có đặt. Lỗi thì sang lựa chọn kế tiếp.
 */
function buildAttempts(user: string, ctx: KeyContext | null): Attempt[] {
  const forced = Deno.env.get('AI_PROVIDER');
  const [mainModel, ...otherModels] = geminiModels();
  const attempts: Attempt[] = [];
  const now = Date.now();
  const usable = (ctx?.keys ?? []).filter(
    (k) => k.status !== 'invalid' && (!k.exhausted_until || new Date(k.exhausted_until).getTime() <= now)
  );
  const keys: { key: string; id?: string; label: string }[] =
    forced === 'ollama'
      ? []
      : [
          ...usable.map((k) => ({ key: k.api_key, id: k.id, label: `${k.label || 'khóa'} …${k.hint}` })),
          ...geminiKeys().map((key, i) => ({ key, label: `hệ thống#${i + 1}` })),
        ];
  for (const k of keys) {
    attempts.push({ label: `gemini:${k.label}`, keyId: k.id, run: () => askGemini(user, mainModel!, k.key) });
  }
  const groq = Deno.env.get('GROQ_API_KEY');
  if (groq && forced !== 'gemini') {
    const model = Deno.env.get('GROQ_MODEL') ?? 'llama-3.3-70b-versatile';
    attempts.push({ label: `groq:${model}`, run: () => askOpenAiCompatible(user, 'Groq', 'https://api.groq.com/openai/v1', groq, model) });
  }
  const openrouter = Deno.env.get('OPENROUTER_API_KEY');
  if (openrouter && forced !== 'gemini') {
    const model = Deno.env.get('OPENROUTER_MODEL') ?? 'meta-llama/llama-3.3-70b-instruct:free';
    attempts.push({ label: `openrouter:${model}`, run: () => askOpenAiCompatible(user, 'OpenRouter', 'https://openrouter.ai/api/v1', openrouter, model) });
  }
  if (Deno.env.get('OLLAMA_API_KEY') && forced !== 'gemini') attempts.push({ label: 'ollama', run: () => askOllama(user) });
  for (const model of otherModels) {
    for (const k of keys) attempts.push({ label: `gemini:${k.label}:${model}`, keyId: k.id, run: () => askGemini(user, model, k.key) });
  }
  return attempts;
}

async function askAi(user: string, ctx: KeyContext | null): Promise<AskResult> {
  const attempts = buildAttempts(user, ctx);
  if (attempts.length === 0) {
    const stored = ctx?.keys ?? [];
    if (stored.length === 0) {
      return { ok: false, status: 400, error: 'Chưa có khóa API nào. Vào Nhận xét → “Khóa AI” để thêm khóa Gemini.' };
    }
    const back = stored
      .filter((k) => k.exhausted_until)
      .map((k) => new Date(k.exhausted_until!).getTime())
      .sort((a, b) => a - b)[0];
    const when = back ? ` Sớm nhất dùng lại được lúc ${new Date(back + 7 * 3600_000).toISOString().slice(11, 16)} (giờ Việt Nam).` : '';
    return { ok: false, status: 429, error: `Tất cả khóa API trong “Khóa AI” đang hết hạn mức hoặc không hợp lệ.${when} Thêm khóa mới ở mục “Khóa AI” để dùng tiếp.` };
  }
  const started = Date.now();
  let first: AskResult | null = null;
  let allQuota = true;
  for (const attempt of attempts) {
    // Supabase cuts a function at ~150s: stop trying new options well before that.
    if (first && Date.now() - started > 90_000) break;
    const result = await attempt.run();
    console.log(JSON.stringify({ event: 'attempt', label: attempt.label, ok: result.ok, status: result.ok ? 200 : result.status }));
    if (attempt.keyId && ctx) await recordKeyResult(ctx, attempt.keyId, result);
    if (result.ok) return result;
    if (result.kind !== 'quota-day' && result.kind !== 'quota-min') allQuota = false;
    first ??= result;
  }
  if (allQuota && attempts.length > 1) {
    return { ok: false, status: 429, error: 'Tất cả khóa API đều đang hết hạn mức. Thêm khóa mới ở mục “Khóa AI”, hoặc chờ hạn mức làm mới (khoảng 14–15 giờ chiều giờ Việt Nam).' };
  }
  return first!;
}

/** Groq, OpenRouter…: giao thức giống OpenAI. */
async function askOpenAiCompatible(user: string, name: string, baseUrl: string, key: string, model: string): Promise<AskResult> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model,
        temperature: 0.9,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: user },
        ],
      }),
    });
  } catch {
    return { ok: false, status: 504, error: `${name} phản hồi quá chậm hoặc không kết nối được.` };
  }
  if (res.status === 429) return { ok: false, status: 429, error: `${name} báo hết hạn mức.` };
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    return { ok: false, status: 502, error: `${name} trả lỗi ${res.status}: ${detail}` };
  }
  const data = await res.json();
  const text = String(data?.choices?.[0]?.message?.content ?? '');
  if (!text) return { ok: false, status: 502, error: `${name} không trả nội dung.` };
  return { ok: true, text };
}

async function askGemini(user: string, model: string, key: string): Promise<AskResult> {

  // Gemini hay báo 503 "đang quá tải" rất ngắn; thử lại vài lần với thời gian chờ tăng dần
  // thay vì bắt giáo viên bấm lại. 429 (hết hạn mức) thì thử thêm một lần rồi báo.
  const thinking = (Deno.env.get('GEMINI_THINKING') ?? 'off').toLowerCase();
  // Some models do not accept this field; on a 400 we retry once without it (below).
  let sendThinking = thinking !== 'off';
  // A hard deadline per call: Supabase kills a function at ~150s (status 546), so a model
  // that stalls must end in a clear message long before that. 3 calls x 45s + waits < 150s.
  const CALL_TIMEOUT_MS = 45_000;
  const call = async (): Promise<Response> => {
    try {
      return await callOnce();
    } catch {
      return new Response('timeout', { status: 504 });
    }
  };
  const callOnce = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.9,
          responseMimeType: 'application/json',
          ...(sendThinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
        },
      }),
    });
  const waits = [2000, 5000];
  const started = Date.now();
  let tries = 1;
  let res = await call();
  if (res.status === 400 && sendThinking) {
    sendThinking = false;
    res = await call();
  }
  // A 429 is not retried here: another key is tried straight away instead of waiting on this one.
  for (let i = 0; i < waits.length && (res.status === 503 || res.status === 500); i++) {
    await new Promise((resolve) => setTimeout(resolve, waits[i]));
    res = await call();
    tries += 1;
  }
  // Visible in Supabase → Edge Functions → generate-feedback → Logs: where the time went.
  console.log(JSON.stringify({ provider: 'gemini', model, status: res.status, tries, ms: Date.now() - started, promptChars: user.length, thinking: sendThinking ? thinking : 'off' }));
  if (res.status === 429) {
    const body = await res.text();
    const perDay = /PerDay|per day/i.test(body);
    return {
      ok: false,
      status: 429,
      kind: perDay ? 'quota-day' : 'quota-min',
      error: perDay
        ? 'Gemini báo hết hạn mức miễn phí trong ngày. Hạn mức làm mới sau nửa đêm giờ Mỹ (khoảng 14–15 giờ chiều giờ Việt Nam).'
        : 'Gemini đang giới hạn tốc độ (gọi quá nhiều trong một phút). Chờ khoảng một phút rồi bấm tạo lại.',
    };
  }
  if (res.status === 403 || (res.status === 400 && /API[_ ]KEY[_ ](INVALID|not valid)|expired/i.test(await res.clone().text()))) {
    return { ok: false, status: 502, kind: 'invalid', error: 'Khóa API Gemini không hợp lệ, đã hết hạn hoặc bị thu hồi.' };
  }
  if (res.status === 504) {
    return {
      ok: false,
      status: 504,
      error: `Gemini phản hồi quá chậm (hơn ${CALL_TIMEOUT_MS / 1000} giây). Thử lại sau ít phút, hoặc đổi sang mô hình nhẹ hơn bằng secret GEMINI_MODEL.`,
    };
  }
  if (res.status === 503) {
    return { ok: false, status: 503, error: 'Gemini đang quá tải (thử lại tự động vài lần vẫn chưa được) — chờ ít phút rồi bấm tạo lại.' };
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    return { ok: false, status: 502, error: `Gemini trả lỗi ${res.status}: ${detail}` };
  }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('');
  if (!text) {
    const reason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason ?? 'không rõ';
    return { ok: false, status: 502, error: `Gemini không trả nội dung (lý do: ${reason}).` };
  }
  return { ok: true, text };
}

async function askOllama(user: string): Promise<AskResult> {
  const key = Deno.env.get('OLLAMA_API_KEY');
  if (!key) return { ok: false, status: 500, error: 'Chưa cấu hình OLLAMA_API_KEY trong Supabase Secrets.' };
  const host = (Deno.env.get('OLLAMA_HOST') ?? 'https://ollama.com').replace(/\/$/, '');
  const model = Deno.env.get('OLLAMA_MODEL') ?? 'gpt-oss:120b';

  const res = await fetch(`${host}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      stream: false,
      think: 'low',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: user },
      ],
      options: { temperature: 0.9 },
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    return { ok: false, status: 502, error: `Ollama trả lỗi ${res.status}: ${detail}` };
  }
  const data = await res.json();
  return { ok: true, text: String(data?.message?.content ?? '') };
}

Deno.serve(async (request: Request) => {
  const handledAt = Date.now();
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return json({ error: 'Chỉ nhận POST.' }, 405);

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return json({ error: 'Dữ liệu quá lớn.' }, 413);

  let req: any;
  try {
    req = JSON.parse(body);
  } catch {
    return json({ error: 'Dữ liệu không hợp lệ.' }, 400);
  }

  const prompt = buildUserPrompt(req);
  if (!prompt) return json({ error: 'Loại yêu cầu không hợp lệ.' }, 400);
  console.log(JSON.stringify({ event: 'request', mode: req.mode, provider: pickProvider(), promptChars: prompt.length }));

  const keyCtx = await loadKeyContext(request.headers.get('Authorization'));

  // Tối đa ba lần thử: mô hình đôi khi trả JSON hỏng, dùng từ bị cấm, hoặc viết trùng nhận xét cũ.
  let lastError = 'Mô hình trả về kết quả không đúng định dạng.';
  let fallback: Record<string, string> | null = null; // dùng được nhưng có từ bị cấm
  let bestRepeat: { out: Record<string, string>; score: number } | null = null; // không có từ cấm nhưng hơi giống bản cũ
  let currentPrompt = prompt;
  for (let attempt = 0; attempt < 3; attempt++) {
    // A further try only while there is clearly time left before Supabase's ~150s cut-off.
    if (attempt > 0 && Date.now() - handledAt > 70_000) break;
    try {
      const result = await askAi(currentPrompt, keyCtx);
      if (!result.ok) return json({ error: result.error }, result.status);
      const parsed = parseOutput(result.text, req.mode);
      const banned = parsed ? findBanned(Object.values(parsed).join(' ')) : null;
      const sim = parsed ? similarityToHistory(parsed, req) : null;
      console.log(JSON.stringify({ event: 'done', mode: req.mode, attempt: attempt + 1, parsed: Boolean(parsed), banned, repeat: sim?.score ?? null, totalMs: Date.now() - handledAt }));
      if (parsed && !banned && sim && !isRepeat(sim)) return json(parsed);
      if (parsed && sim) {
        if (banned) fallback = parsed;
        else if (!bestRepeat || sim.score < bestRepeat.score) bestRepeat = { out: parsed, score: sim.score };
        // Tell the model exactly what repeated, so the next try changes it rather than rolling the dice again.
        if (isRepeat(sim)) {
          currentPrompt = `${prompt}\n\nBẢN VIẾT TRƯỚC BỊ TRÙNG với nhận xét đã có. Các câu trùng:\n${sim.repeated.slice(0, 6).map((s) => `- ${s}`).join('\n')}\nHãy viết lại TOÀN BỘ, đổi cách mở đầu, cấu trúc câu và từ vựng; mọi câu phải khác các nhận xét cũ.`;
        }
      }
    } catch (err) {
      lastError = `Không gọi được AI: ${(err as Error).message}`;
    }
  }
  // A comment that still echoes an old one is not handed over silently: say so, the teacher regenerates.
  if (bestRepeat && bestRepeat.score >= 0.7 && !fallback) {
    return json({ error: 'AI vẫn viết trùng với nhận xét cũ sau nhiều lần thử. Bấm tạo lại để có bản khác.' }, 502);
  }
  if (bestRepeat) return json(bestRepeat.out);
  if (fallback) return json(fallback);
  return json({ error: lastError }, 502);
});
