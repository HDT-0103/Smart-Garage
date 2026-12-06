import { state, notify, fireCondition, latest } from '../store.js';
import { now } from '../utils/format.js';
import { sendCommand } from '../services/device.js';
import { addLog } from './log.js';
import { setFan } from './fan.js';

// Gọi sau mỗi lần đọc cảm biến môi trường
export function checkFire(temp, gas) {
  const f = state.fire;
  const cause = fireCondition(temp, gas);
  if (f.suppressed && !cause) {
    f.suppressed = false;
    addLog('fire', 'good', 'shield-check', 'Chỉ số đã về mức an toàn, giám sát báo cháy hoạt động lại');
  }
  if (!f.alarm && !f.suppressed && cause) triggerAlarm(cause);
}

export function triggerAlarm(cause) {
  const f = state.fire;
  Object.assign(f, { alarm: true, cause, since: now() });
  sendCommand({ alarm: true, siren: f.sirenEnabled });
  addLog('fire', 'crit', 'fire', `Báo cháy: ${cause}`);
  if (state.fan.mode === 'auto') setFan(true, 'Quạt bật do đang báo cháy');
}

// Mô phỏng cảm biến IR phát hiện tín hiệu (chỉ dùng ở chế độ mô phỏng)
export function simIrDetected() {
  if (!state.fire.alarm) triggerAlarm('Cảm biến IR phát hiện tín hiệu (mô phỏng lửa)');
}

// Nút nhấn báo cháy tại chỗ
export function pressFireButton() {
  state.fire.buttonPressed = true;
  if (!state.fire.alarm) triggerAlarm('Có người nhấn nút báo cháy');
  else notify();
}

// Tắt báo cháy từ web: tắt đèn cảnh báo và loa. Nếu chỉ số vẫn vượt ngưỡng thì tạm
// không báo lại cho tới khi chỉ số về an toàn, tránh việc vừa tắt đã kêu lại ngay.
// Giao diện phải hỏi mã PIN trước khi gọi (xem components/alarmActions.js).
export function turnOffAlarm() {
  const f = state.fire;
  if (!f.alarm) return;
  const stillOver = !!fireCondition();
  Object.assign(f, { alarm: false, cause: null, since: null, buttonPressed: false, suppressed: stillOver });
  sendCommand({ alarm: false });
  addLog('fire', stillOver ? 'warn' : 'good', 'bell-slash',
    `Đã tắt báo cháy từ web (xác thực bằng mã PIN)${stillOver ? ', chỉ số vẫn còn cao' : ''}`);
}

export function setSiren(enabled) {
  const f = state.fire;
  if (f.sirenEnabled === enabled) return;
  f.sirenEnabled = enabled;
  sendCommand({ siren: enabled });
  addLog('fire', enabled ? '' : 'warn', enabled ? 'speaker-high' : 'speaker-slash',
    enabled ? 'Đã bật loa báo động' : 'Đã tắt loa báo động (xác thực bằng mã PIN)');
}

// Chế độ thật: ESP32 báo trạng thái báo cháy (topic garage/fire/state)
// { alarm, cause: 'gas' | 'temp' | 'button' | 'ir', siren, button, suppressed }
const CAUSES = {
  gas: () => `Khí gas (MQ-2) ${latest('gas') ?? '--'} vượt ngưỡng`,
  ir: () => 'Cảm biến IR phát hiện tín hiệu (mô phỏng lửa)',
  temp: () => `Nhiệt độ ${latest('temp') ?? '--'}°C vượt ngưỡng`,
  button: () => 'Có người nhấn nút báo cháy',
};

export function applyFireState(data, { quiet = false } = {}) {
  const f = state.fire;
  if (typeof data.siren === 'boolean') f.sirenEnabled = data.siren;
  if (typeof data.button === 'boolean') f.buttonPressed = data.button;
  if (typeof data.suppressed === 'boolean') f.suppressed = data.suppressed;

  if (data.alarm && !f.alarm) {
    Object.assign(f, { alarm: true, cause: CAUSES[data.cause]?.() ?? 'Không rõ nguyên nhân', since: now() });
    if (!quiet) addLog('fire', 'crit', 'fire', `Báo cháy: ${f.cause}`);
  } else if (data.alarm === false && f.alarm) {
    Object.assign(f, { alarm: false, cause: null, since: null });
    if (!quiet) addLog('fire', 'good', 'shield-check', 'ESP32 báo đã tắt báo cháy');
  }
  notify();
}
