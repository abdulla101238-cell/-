// Late reasons offered on the admin page and (without 'بدون عذر') on the check-in screen.
export const LATE_REASONS = ['ازدحام مروري', 'ظرف صحي', 'موعد طبي', 'ظرف عائلي', 'توصيل الأبناء', 'ساعات رعاية', 'نوبات (Shift)', 'عطل في السيارة', 'استئذان مسبق', 'مهمة رسمية', 'بدون عذر', 'أخرى'];
export const KIOSK_LATE_REASONS = LATE_REASONS.filter((r) => r !== 'بدون عذر');
// Reasons for checking out before the end of the working day.
export const EARLY_REASONS = ['انتهاء التصحيح', 'ساعات رعاية', 'ظرف صحي', 'موعد طبي', 'ظرف عائلي', 'استئذان', 'مهمة رسمية', 'أخرى'];
