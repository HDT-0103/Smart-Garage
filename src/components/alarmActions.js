// Thao tác nhạy cảm với báo cháy: luôn hỏi mã PIN trước khi thực hiện.
// Dùng chung cho dải cảnh báo và tab Báo cháy.
import { state, fireCondition } from '../store.js';
import { turnOffAlarm, setSiren } from '../logic/fire.js';
import { askPin } from './ui/PinDialog.js';

export async function requestAlarmOff() {
  const stillOver = !!fireCondition();
  const ok = await askPin({
    title: 'Tắt báo cháy?',
    message: 'Còi và đèn cảnh báo trong hầm sẽ tắt. Chỉ tắt khi đã kiểm tra hiện trường.',
    warning: stillOver ? 'Chỉ số vẫn đang vượt ngưỡng. Hệ thống sẽ tạm không báo lại cho tới khi chỉ số về mức an toàn.' : null,
    confirmLabel: 'Tắt báo cháy',
  });
  if (ok) turnOffAlarm();
}

// Bật loa không cần PIN, tắt loa thì cần
export async function requestSirenToggle() {
  if (!state.fire.sirenEnabled) { setSiren(true); return; }
  const ok = await askPin({
    title: 'Tắt loa báo động?',
    message: 'Loa trong hầm sẽ không kêu khi có cháy. Đèn cảnh báo vẫn hoạt động.',
    confirmLabel: 'Tắt loa',
  });
  if (ok) setSiren(false);
}
