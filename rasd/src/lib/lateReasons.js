// Late reasons offered on the admin page and (without 'بدون عذر') on the check-in screen.
export const LATE_REASONS = ['ازدحام مروري', 'ظرف صحي', 'موعد طبي', 'ظرف عائلي', 'توصيل الأبناء', 'عطل في السيارة', 'استئذان مسبق', 'مهمة رسمية', 'بدون عذر', 'أخرى'];
export const KIOSK_LATE_REASONS = LATE_REASONS.filter((r) => r !== 'بدون عذر');
