import { state, notify } from '../store.js';
import { now } from '../utils/format.js';

const MAX_ENTRIES = 80;

/**
 * Ghi một sự kiện vào nhật ký.
 * @param {'sys'|'park'|'light'|'fire'|'fan'} cat  nhóm, dùng để lọc
 * @param {''|'on'|'good'|'warn'|'crit'} kind      màu của icon
 * @param {string} icon                             tên icon Phosphor (không có tiền tố ph-)
 * @param {string} msg
 */
export function addLog(cat, kind, icon, msg) {
  state.log.unshift({ t: now(), cat, kind, icon, msg });
  if (state.log.length > MAX_ENTRIES) state.log.length = MAX_ENTRIES;
  notify();
}
