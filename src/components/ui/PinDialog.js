// Hộp thoại xác nhận bằng mã PIN cho thao tác nhạy cảm.
// Sai 3 lần thì khoá 30 giây.
import './PinDialog.css';
import { html, $ } from '../../utils/dom.js';
import { prefs } from '../../settings.js';

const MAX_FAILS = 3, LOCK_MS = 30000;
let dlg = null, fails = 0, lockedUntil = 0;

function build() {
  const el = html(`
    <dialog class="pin-dlg" aria-labelledby="pin-title">
      <form method="dialog" novalidate>
        <div class="pd-ico"><i class="ph-fill ph-lock-key"></i></div>
        <h3 id="pin-title"></h3>
        <p class="msg"></p>
        <p class="warnline" hidden><i class="ph-bold ph-warning"></i><span></span></p>
        <label for="pin-input">Mã PIN</label>
        <input id="pin-input" type="password" inputmode="numeric" autocomplete="off" maxlength="6" aria-describedby="pin-err">
        <p class="err" id="pin-err" role="alert"></p>
        <div class="acts">
          <button type="button" class="btn cancel">Huỷ</button>
          <button type="submit" class="btn danger ok"></button>
        </div>
      </form>
    </dialog>`);
  document.body.append(el);
  return el;
}

/**
 * Mở hộp thoại và chờ người dùng nhập đúng PIN.
 * @returns {Promise<boolean>} true nếu xác nhận thành công
 */
export function askPin({ title, message, warning = null, confirmLabel = 'Xác nhận' }) {
  dlg ??= build();
  const input = $('#pin-input', dlg), err = $('.err', dlg), warn = $('.warnline', dlg);
  $('#pin-title', dlg).textContent = title;
  $('.msg', dlg).textContent = message;
  warn.hidden = !warning;
  $('span', warn).textContent = warning ?? '';
  $('.ok', dlg).innerHTML = `<i class="ph ph-check"></i>${confirmLabel}`;
  input.value = '';
  err.textContent = '';
  input.removeAttribute('aria-invalid');

  return new Promise(resolve => {
    const form = $('form', dlg);
    const finish = ok => {
      form.removeEventListener('submit', onSubmit);
      $('.cancel', dlg).removeEventListener('click', onCancel);
      dlg.removeEventListener('cancel', onCancel);
      dlg.close();
      resolve(ok);
    };
    const onCancel = e => { e.preventDefault(); finish(false); };
    const onSubmit = e => {
      e.preventDefault();
      const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (wait > 0) { err.textContent = `Nhập sai quá nhiều lần. Thử lại sau ${wait} giây.`; return; }
      if (input.value === prefs.pin) { fails = 0; finish(true); return; }
      fails++;
      input.setAttribute('aria-invalid', 'true');
      input.select();
      if (fails >= MAX_FAILS) {
        fails = 0;
        lockedUntil = Date.now() + LOCK_MS;
        err.textContent = `Sai mã PIN ${MAX_FAILS} lần. Tạm khoá ${LOCK_MS / 1000} giây.`;
      } else {
        err.textContent = `Mã PIN không đúng. Còn ${MAX_FAILS - fails} lần thử.`;
      }
    };
    form.addEventListener('submit', onSubmit);
    $('.cancel', dlg).addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onCancel);
    dlg.showModal();
    input.focus();
  });
}
