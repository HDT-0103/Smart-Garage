// Cảnh báo trên trình duyệt: thông báo hệ thống (Notification API) và còi (Web Audio).
// Chỉ phản ứng khi trạng thái đổi (vừa báo cháy, vừa mất kết nối...), không lặp mỗi giây.
import { subscribe, latest, offlineDevices } from '../store.js';
import { T } from '../config.js';
import { prefs } from '../settings.js';

let audio = null;
let sirenTimer = null;
let prev = { alarm: false, gasHigh: false, offline: new Set() };

/* ---------- Âm thanh ---------- */
// Trình duyệt chỉ cho phát tiếng sau khi người dùng đã tương tác với trang
function unlockAudio() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
}

function beep(freq, dur) {
  const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function startSiren() {
  if (sirenTimer || !audio || audio.state !== 'running') return;
  let high = false;
  const play = () => { high = !high; beep(high ? 960 : 720, 0.4); };
  play();
  sirenTimer = setInterval(play, 450);
}

function stopSiren() {
  clearInterval(sirenTimer);
  sirenTimer = null;
}

// Nút "Phát thử" trong Cài đặt
export function playTestSound() {
  unlockAudio();
  beep(960, 0.3);
  setTimeout(() => beep(720, 0.3), 350);
}

/* ---------- Thông báo ---------- */
export const notifySupported = () => 'Notification' in window;
export const notifyPermission = () => (notifySupported() ? Notification.permission : 'unsupported');

export async function requestNotifyPermission() {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

function push(title, body, tag) {
  if (!prefs.notify || notifyPermission() !== 'granted') return;
  try { new Notification(title, { body, tag, requireInteraction: tag === 'fire' }); } catch {}
}

/* ---------- Theo dõi store ---------- */
export function startAlerts() {
  addEventListener('pointerdown', unlockAudio, { passive: true });
  addEventListener('keydown', unlockAudio);

  subscribe(state => {
    const alarm = state.fire.alarm;
    const gas = latest('gas');
    const gasHigh = gas >= T.gasFanOn;
    const offline = offlineDevices();

    if (alarm && !prev.alarm) push('Báo cháy trong hầm xe', state.fire.cause, 'fire');
    if (gasHigh && !prev.gasHigh && !alarm) push('Khí gas cao', `Nồng độ đang ở ${gas} ppm`, 'gas');
    offline.forEach(d => { if (!prev.offline.has(d.id)) push('Thiết bị mất kết nối', `${d.name} không còn gửi dữ liệu`, `dev-${d.id}`); });

    prev = { alarm, gasHigh, offline: new Set(offline.map(d => d.id)) };

    if (alarm && prefs.sound) startSiren();
    else stopSiren();
  });
}
