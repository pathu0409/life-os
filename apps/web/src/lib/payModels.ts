import type { PayModel } from '@life-os/core';

/** Presentation metadata for each pay model — labels, hints and the unit suffix shown beside a rate. */
export const PAY_MODEL_OPTIONS: { value: PayModel; label: string; hint: string; unit: string }[] = [
  { value: 'none', label: 'Không lương', hint: 'Chỉ để sắp xếp lịch — Gym, xem phim...', unit: '' },
  { value: 'hourly', label: 'Theo giờ', hint: 'Nhân theo số giờ trên lịch', unit: '/ giờ' },
  { value: 'per_period', label: 'Theo tiết', hint: 'Nhân theo số tiết của buổi', unit: '/ tiết' },
  { value: 'per_session', label: 'Khoán buổi', hint: 'Cố định mỗi buổi, không phụ thuộc thời lượng', unit: '/ buổi' },
  { value: 'manual', label: 'Linh động', hint: 'Tự nhập số tiền cho từng ngày', unit: '' },
  { value: 'monthly', label: 'Lương tháng', hint: 'Cố định mỗi tháng, không phụ thuộc số buổi', unit: '/ tháng' },
];

export function payModelLabel(payModel: PayModel): string {
  return PAY_MODEL_OPTIONS.find((option) => option.value === payModel)?.label ?? payModel;
}

export function payModelUnit(payModel: PayModel): string {
  return PAY_MODEL_OPTIONS.find((option) => option.value === payModel)?.unit ?? '';
}
