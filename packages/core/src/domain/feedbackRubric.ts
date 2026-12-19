/**
 * Nhận xét học viên — tiêu chí và câu mô tả theo từng mức điểm.
 *
 * Điểm 1–5 (5 là tốt nhất). Mỗi tiêu chí có một câu mô tả cho mỗi mức; câu này
 * tự điền vào ô ghi chú khi giáo viên tích điểm, giáo viên sửa lại nếu cần, và
 * chữ cuối cùng mới là thứ đưa cho AI. Câu viết sẵn theo giọng phụ huynh đọc
 * được: nêu việc học viên làm được/chưa làm được, không chê thẳng.
 *
 * ĐÂY LÀ BẢN NHÁP — nội dung chuyên môn của trung tâm, cần giáo viên duyệt.
 * Sửa chữ trong file này là đủ; không nơi nào khác trong app giữ các câu này.
 */

export type FeedbackKind = 'programming' | 'robotics' | 'project' | 'demoProgramming' | 'demoRobotics';

export type FeedbackScore = 1 | 2 | 3 | 4 | 5;
export const FEEDBACK_SCORES: FeedbackScore[] = [1, 2, 3, 4, 5];

export interface FeedbackCriterion {
  id: string;
  label: string;
  /** Mô tả ngắn tiêu chí đánh giá điều gì (dùng làm tooltip). */
  hint: string;
  /** Câu mô tả theo mức: index 0 = mức 1 … index 4 = mức 5. */
  levels: [string, string, string, string, string];
  /** Tiêu chí có thể gợi ý điểm từ sổ chấm bài tập về nhà. */
  fromHomework?: boolean;
}

export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  programming: 'Lập trình',
  robotics: 'Robotics',
  project: 'Dự án cuối khóa',
  demoProgramming: 'Buổi demo cuối khóa (Lập trình)',
  demoRobotics: 'Buổi demo cuối khóa (Robotics)',
};

const PROGRAMMING: FeedbackCriterion[] = [
  {
    id: 'attitude',
    label: 'Thái độ học tập',
    hint: 'Mức độ tập trung, nghiêm túc, tự giác, hợp tác và tuân thủ nội quy.',
    levels: [
      'Học viên chưa tập trung, thường xuyên cần nhắc nhở và chưa tuân thủ nội quy lớp.',
      'Học viên còn mất tập trung trong giờ, cần giáo viên nhắc nhở nhiều lần.',
      'Học viên tập trung ở mức trung bình, đôi lúc cần nhắc nhở để theo kịp lớp.',
      'Học viên tập trung, nghiêm túc và hợp tác tốt với thầy cô, bạn bè trong lớp.',
      'Học viên rất tập trung, tự giác, hợp tác tốt và luôn tuân thủ nội quy của lớp.',
    ],
  },
  {
    id: 'absorption',
    label: 'Khả năng tiếp thu kiến thức',
    hint: 'Khả năng hiểu, ghi nhớ kiến thức và nội dung bài học.',
    levels: [
      'Học viên chưa nắm được kiến thức của buổi học, cần được giảng lại từ đầu.',
      'Học viên mới hiểu một phần nhỏ kiến thức, cần được hướng dẫn thêm nhiều.',
      'Học viên nắm được phần kiến thức cơ bản, cần nhắc lại để ghi nhớ chắc hơn.',
      'Học viên hiểu kiến thức ngay trong buổi học và ghi nhớ khá tốt.',
      'Học viên hiểu nhanh, ghi nhớ tốt kiến thức và có thể giải thích lại cho bạn.',
    ],
  },
  {
    id: 'practiceSpeed',
    label: 'Tốc độ thực hành',
    hint: 'Tốc độ hoàn thành bài tập, khả năng theo kịp tiến độ buổi học.',
    levels: [
      'Học viên chưa theo kịp tiến độ, thường chưa hoàn thành bài tập trong buổi học.',
      'Học viên thực hành chậm, cần thêm thời gian để hoàn thành bài tập.',
      'Học viên hoàn thành bài tập ở mức trung bình, đôi lúc chậm hơn tiến độ chung.',
      'Học viên thực hành nhanh, hoàn thành bài tập đúng tiến độ của lớp.',
      'Học viên thực hành rất nhanh, hoàn thành sớm và có thể làm thêm bài nâng cao.',
    ],
  },
  {
    id: 'application',
    label: 'Khả năng vận dụng',
    hint: 'Khả năng áp dụng kiến thức đã học để giải quyết bài tập.',
    levels: [
      'Học viên chưa biết áp dụng kiến thức đã học vào bài tập.',
      'Học viên áp dụng được khi có hướng dẫn từng bước của giáo viên.',
      'Học viên áp dụng được kiến thức vào các bài tập quen thuộc.',
      'Học viên áp dụng tốt kiến thức đã học để giải quyết bài tập của buổi.',
      'Học viên vận dụng linh hoạt kiến thức, giải được cả những bài tập mở rộng.',
    ],
  },
  {
    id: 'participation',
    label: 'Mức độ tham gia và phát biểu',
    hint: 'Chủ động trả lời câu hỏi, đóng góp ý kiến và tham gia hoạt động trên lớp.',
    levels: [
      'Học viên chưa tham gia phát biểu hay các hoạt động của lớp.',
      'Học viên ít tham gia, chỉ phát biểu khi được giáo viên gọi.',
      'Học viên tham gia hoạt động của lớp ở mức vừa phải.',
      'Học viên tích cực trả lời câu hỏi và tham gia các hoạt động của lớp.',
      'Học viên rất tích cực phát biểu, đóng góp ý kiến và hào hứng với mọi hoạt động.',
    ],
  },
  {
    id: 'initiative',
    label: 'Mức độ chủ động trao đổi',
    hint: 'Chủ động hỏi giáo viên khi gặp khó khăn, lỗi lập trình hoặc chưa hiểu bài.',
    levels: [
      'Học viên chưa chủ động hỏi khi gặp khó khăn, thường bỏ dở khi gặp lỗi.',
      'Học viên ngại hỏi, cần giáo viên đến hỗ trợ mới trao đổi về điều chưa hiểu.',
      'Học viên hỏi giáo viên khi gặp khó khăn nhưng chưa thường xuyên.',
      'Học viên chủ động hỏi giáo viên khi gặp lỗi hoặc chưa hiểu bài.',
      'Học viên rất chủ động trao đổi, tự tìm hướng xử lý lỗi và hỏi đúng chỗ cần thiết.',
    ],
  },
  {
    id: 'homework',
    label: 'Bài tập về nhà',
    hint: 'Mức độ hoàn thành bài tập được giao và khả năng tự học tại nhà.',
    fromHomework: true,
    levels: [
      'Học viên chưa hoàn thành bài tập về nhà, hầu hết các bài chưa nộp.',
      'Học viên hoàn thành rất ít bài tập về nhà, nhiều bài còn thiếu.',
      'Học viên hoàn thành một số bài tập về nhà, đôi lúc nộp chưa đầy đủ.',
      'Học viên hoàn thành bài tập về nhà khá đầy đủ và đúng hạn.',
      'Học viên luôn hoàn thành đầy đủ, đúng hạn và tự học tốt tại nhà.',
    ],
  },
];

const ROBOTICS: FeedbackCriterion[] = [
  {
    id: 'attitude',
    label: 'Thái độ học tập',
    hint: 'Tập trung, nghiêm túc, hợp tác và tham gia hoạt động trên lớp.',
    levels: [
      'Học viên chưa tập trung, cần nhắc nhở nhiều và chưa tham gia hoạt động nhóm.',
      'Học viên còn mất tập trung, tham gia hoạt động của lớp chưa đều.',
      'Học viên tập trung ở mức trung bình, đôi lúc cần nhắc nhở.',
      'Học viên tập trung, nghiêm túc và hợp tác tốt với các bạn trong nhóm.',
      'Học viên rất tập trung, hợp tác tốt và tích cực tham gia mọi hoạt động.',
    ],
  },
  {
    id: 'assembly',
    label: 'Kỹ năng lắp ráp',
    hint: 'Tốc độ, độ chính xác, số lượng lỗi và khả năng hoàn thiện mô hình.',
    levels: [
      'Học viên chưa lắp được mô hình, cần giáo viên hỗ trợ trong hầu hết các bước.',
      'Học viên lắp còn chậm và sai nhiều, cần hướng dẫn thêm để hoàn thiện mô hình.',
      'Học viên lắp được mô hình nhưng còn một số lỗi nhỏ cần chỉnh sửa.',
      'Học viên lắp ráp nhanh, chính xác và hoàn thiện được mô hình đúng yêu cầu.',
      'Học viên lắp ráp rất nhanh, gần như không có lỗi và hoàn thiện mô hình chắc chắn.',
    ],
  },
  {
    id: 'coding',
    label: 'Kỹ năng lập trình',
    hint: 'Khả năng ghi nhớ câu lệnh, hiểu chương trình và điều khiển robot theo yêu cầu.',
    levels: [
      'Học viên chưa nhớ các câu lệnh, cần được hướng dẫn lại từ đầu.',
      'Học viên nhớ được ít câu lệnh, cần hỗ trợ để điều khiển robot theo yêu cầu.',
      'Học viên hiểu chương trình cơ bản và điều khiển được robot khi có gợi ý.',
      'Học viên ghi nhớ tốt câu lệnh và điều khiển robot đúng theo yêu cầu.',
      'Học viên nắm vững câu lệnh, hiểu chương trình và tự điều khiển robot linh hoạt.',
    ],
  },
  {
    id: 'tidiness',
    label: 'Ý thức dọn dẹp',
    hint: 'Khả năng thu dọn linh kiện, thiết bị nhanh chóng, đầy đủ và đúng vị trí.',
    levels: [
      'Học viên chưa có ý thức thu dọn, cần nhắc nhở và hỗ trợ khi dọn linh kiện.',
      'Học viên thu dọn chậm, còn bỏ sót linh kiện và cần nhắc nhở.',
      'Học viên thu dọn được nhưng đôi lúc chưa đầy đủ hoặc chưa đúng vị trí.',
      'Học viên thu dọn linh kiện khá nhanh, đầy đủ và đúng vị trí.',
      'Học viên thu dọn rất nhanh, gọn gàng, đầy đủ và còn giúp đỡ các bạn.',
    ],
  },
];

const PROJECT: FeedbackCriterion[] = [
  {
    id: 'attitude',
    label: 'Thái độ thực hiện dự án',
    hint: 'Mức độ tập trung, nghiêm túc, chủ động và tránh làm việc riêng trong quá trình thực hiện.',
    levels: [
      'Học viên chưa tập trung vào dự án, thường làm việc riêng và cần nhắc nhở nhiều.',
      'Học viên còn mất tập trung, cần nhắc nhở để duy trì việc thực hiện dự án.',
      'Học viên thực hiện dự án ở mức trung bình, đôi lúc cần nhắc nhở.',
      'Học viên tập trung, nghiêm túc và chủ động trong quá trình thực hiện dự án.',
      'Học viên rất tập trung, chủ động và nghiêm túc xuyên suốt quá trình thực hiện dự án.',
    ],
  },
  {
    id: 'progress',
    label: 'Tiến độ hoàn thành',
    hint: 'Tốc độ phát triển sản phẩm và khả năng đáp ứng tiến độ đề ra.',
    levels: [
      'Dự án của học viên đang chậm so với tiến độ, còn nhiều hạng mục chưa thực hiện.',
      'Học viên tiến triển chậm, cần được hỗ trợ để kịp tiến độ đề ra.',
      'Học viên đáp ứng một phần tiến độ, còn một số hạng mục cần hoàn thành thêm.',
      'Học viên hoàn thành dự án đúng tiến độ đề ra.',
      'Học viên phát triển sản phẩm nhanh, hoàn thành vượt tiến độ.',
    ],
  },
  {
    id: 'function',
    label: 'Chức năng sản phẩm',
    hint: 'Mức độ hoàn thiện, tính chính xác và khả năng hoạt động ổn định của các chức năng.',
    levels: [
      'Sản phẩm mới có rất ít chức năng và chưa hoạt động ổn định.',
      'Sản phẩm có một số chức năng nhưng còn lỗi, cần chỉnh sửa nhiều.',
      'Sản phẩm có các chức năng cơ bản, còn một vài lỗi cần khắc phục.',
      'Sản phẩm có đủ chức năng chính và hoạt động khá ổn định.',
      'Sản phẩm hoàn thiện, các chức năng chính xác và hoạt động ổn định.',
    ],
  },
  {
    id: 'design',
    label: 'Thiết kế và trải nghiệm sản phẩm',
    hint: 'Bố cục, màu sắc, hình ảnh, tính thẩm mỹ và mức độ thuận tiện khi sử dụng.',
    levels: [
      'Sản phẩm chưa có bố cục rõ ràng, cần được thiết kế lại để dễ sử dụng.',
      'Bố cục và màu sắc của sản phẩm còn đơn giản, cần chú ý hơn tới tính thẩm mỹ.',
      'Sản phẩm có bố cục cơ bản, cần chăm chút thêm về màu sắc và hình ảnh.',
      'Sản phẩm có bố cục hợp lý, màu sắc hài hòa và khá dễ sử dụng.',
      'Sản phẩm đẹp mắt, bố cục sáng tạo và rất thuận tiện khi sử dụng.',
    ],
  },
  {
    id: 'independence',
    label: 'Khả năng tự thực hiện',
    hint: 'Khả năng tự triển khai yêu cầu, vận dụng kiến thức đã học và mức độ phụ thuộc vào giáo viên.',
    levels: [
      'Học viên phụ thuộc nhiều vào giáo viên ở hầu hết các bước thực hiện.',
      'Học viên cần giáo viên hướng dẫn thường xuyên mới triển khai được yêu cầu.',
      'Học viên tự thực hiện được một phần, cần hỗ trợ ở những chỗ khó.',
      'Học viên tự triển khai được yêu cầu và vận dụng tốt kiến thức đã học.',
      'Học viên hoàn toàn tự thực hiện, vận dụng linh hoạt kiến thức và ít cần hỗ trợ.',
    ],
  },
  {
    id: 'homework',
    label: 'Bài tập và tiến độ tại nhà',
    hint: 'Tuần này bạn có làm sản phẩm ở nhà không và làm được đến đâu (giáo viên tự chọn, không lấy từ bảng bài tập).',
    levels: [
      'Học viên chưa thực hiện công việc được giao ở nhà, dự án chưa có tiến triển.',
      'Học viên hoàn thành rất ít công việc được giao ở nhà.',
      'Học viên hoàn thành một phần công việc ở nhà, chưa đều đặn.',
      'Học viên hoàn thành khá đầy đủ công việc được giao và tiếp tục phát triển dự án ở nhà.',
      'Học viên luôn hoàn thành đầy đủ và chủ động phát triển thêm dự án tại nhà.',
    ],
  },
];

/** Ở buổi demo, phần việc ở nhà chỉ là sản phẩm cuối khóa: bạn có làm xong và mang đến trình bày không. */
const DEMO_PRODUCT: FeedbackCriterion = {
  id: 'demoProduct',
  label: 'Sản phẩm cuối khóa (làm ở nhà)',
  hint: 'Bạn có tự làm sản phẩm cuối khóa ở nhà và hoàn thành đến đâu.',
  levels: [
    'Học viên chưa làm sản phẩm cuối khóa nên chưa có gì để trình bày.',
    'Học viên mới làm được một phần nhỏ của sản phẩm cuối khóa.',
    'Học viên đã làm được phần cơ bản của sản phẩm, còn một số phần chưa xong.',
    'Học viên đã hoàn thành sản phẩm cuối khóa và mang đến trình bày.',
    'Học viên hoàn thành sản phẩm cuối khóa rất tốt, có thêm ý tưởng riêng của mình.',
  ],
};

/** Buổi demo lớp lập trình: bạn lên trình bày game của mình trước giám khảo. */
const DEMO_PROGRAMMING: FeedbackCriterion[] = [
  DEMO_PRODUCT,
  {
    id: 'demoAttitude',
    label: 'Thái độ thuyết trình',
    hint: 'Sự nghiêm túc, bình tĩnh và tôn trọng người nghe khi lên trình bày.',
    levels: [
      'Học viên còn lúng túng, chưa sẵn sàng khi lên trình bày sản phẩm.',
      'Học viên hơi e ngại, cần động viên nhiều mới trình bày được.',
      'Học viên trình bày nghiêm túc nhưng còn hồi hộp, chưa thoải mái.',
      'Học viên nghiêm túc, bình tĩnh và lịch sự khi trình bày.',
      'Học viên rất nghiêm túc, bình tĩnh và biết tương tác tốt với người nghe.',
    ],
  },
  {
    id: 'demoVoice',
    label: 'Trình bày to, rõ, tự tin',
    hint: 'Giọng nói to rõ, nói trôi chảy và tự tin.',
    levels: [
      'Học viên nói rất nhỏ, ngập ngừng, người nghe khó nghe rõ.',
      'Học viên nói còn nhỏ và ngắt quãng, chưa thật tự tin.',
      'Học viên nói đủ nghe nhưng đôi lúc ngập ngừng hoặc nhìn vào bài nhiều.',
      'Học viên nói to, rõ và khá tự tin.',
      'Học viên nói to, rõ ràng, trôi chảy và rất tự tin trước người nghe.',
    ],
  },
  {
    id: 'demoSlide',
    label: 'Slide thuyết trình',
    hint: 'Slide có rõ ràng, dễ nhìn, đủ ý và có hình ảnh minh họa không.',
    levels: [
      'Học viên chưa có slide hoặc slide còn thiếu nhiều nội dung.',
      'Slide còn sơ sài, nhiều chữ hoặc khó theo dõi.',
      'Slide có đủ ý chính, cần chăm chút thêm cách trình bày và hình ảnh.',
      'Slide rõ ràng, đủ ý và dễ nhìn.',
      'Slide đẹp, rõ ý, có hình ảnh minh họa sinh động và hỗ trợ tốt cho phần trình bày.',
    ],
  },
  {
    id: 'demoCode',
    label: 'Nắm câu lệnh và giải thích code trong game',
    hint: 'Hiểu các câu lệnh đã dùng và giải thích được game của mình hoạt động ra sao.',
    levels: [
      'Học viên chưa giải thích được các câu lệnh trong game của mình.',
      'Học viên giải thích được rất ít, cần gợi ý nhiều.',
      'Học viên giải thích được những phần cơ bản của game, còn lúng túng ở phần khó.',
      'Học viên nắm được câu lệnh và giải thích khá rõ game hoạt động ra sao.',
      'Học viên nắm vững câu lệnh, giải thích rõ ràng từng phần và hiểu vì sao game chạy như vậy.',
    ],
  },
  {
    id: 'demoQa',
    label: 'Trả lời câu hỏi ngoài',
    hint: 'Trả lời được các câu hỏi của giám khảo hoặc người nghe ngoài nội dung đã chuẩn bị.',
    levels: [
      'Học viên chưa trả lời được các câu hỏi thêm.',
      'Học viên trả lời được rất ít, cần gợi ý nhiều.',
      'Học viên trả lời được một số câu hỏi quen thuộc.',
      'Học viên trả lời được phần lớn các câu hỏi thêm.',
      'Học viên trả lời tự tin, đúng ý và còn giải thích thêm được.',
    ],
  },
];

/** Buổi demo lớp robotics: như tiêu chí buổi học, thêm phần thuyết trình và trả lời giám khảo. */
const DEMO_ROBOTICS: FeedbackCriterion[] = [
  DEMO_PRODUCT,
  ...ROBOTICS,
  {
    id: 'demoPresent',
    label: 'Thuyết trình',
    hint: 'Trình bày to, rõ, tự tin và giới thiệu được mô hình của mình.',
    levels: [
      'Học viên chưa trình bày được về mô hình của mình, nói rất nhỏ hoặc ngập ngừng.',
      'Học viên trình bày còn ngắt quãng, cần động viên và gợi ý nhiều.',
      'Học viên giới thiệu được mô hình ở mức cơ bản, đôi lúc còn ngập ngừng.',
      'Học viên giới thiệu mô hình to, rõ và khá tự tin.',
      'Học viên giới thiệu mô hình rõ ràng, trôi chảy và rất tự tin trước người nghe.',
    ],
  },
  {
    id: 'demoJudge',
    label: 'Trả lời câu hỏi của giám khảo',
    hint: 'Trả lời được các câu hỏi của giám khảo về mô hình và chương trình.',
    levels: [
      'Học viên chưa trả lời được câu hỏi của giám khảo.',
      'Học viên trả lời được rất ít, cần gợi ý nhiều.',
      'Học viên trả lời được một số câu hỏi quen thuộc.',
      'Học viên trả lời được phần lớn câu hỏi của giám khảo.',
      'Học viên trả lời tự tin, đúng ý và giải thích thêm được về mô hình.',
    ],
  },
];

export const FEEDBACK_CRITERIA: Record<FeedbackKind, FeedbackCriterion[]> = {
  programming: PROGRAMMING,
  robotics: ROBOTICS,
  project: PROJECT,
  demoProgramming: DEMO_PROGRAMMING,
  demoRobotics: DEMO_ROBOTICS,
};
