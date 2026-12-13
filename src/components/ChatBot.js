// Chatbot trợ lý hầm xe: nút nổi góc dưới phải, mở ra khung chat.
// Câu hỏi gửi lên backend (POST /api/chat), backend gọi Gemini kèm trạng thái hầm xe hiện tại.
import './ChatBot.css';
import { html, $ } from '../utils/dom.js';
import { LIVE } from '../config.js';
import { api } from '../services/auth.js';

const KEY = 'garage-chat';
const SUGGEST = ['Hầm xe còn chỗ trống không?', 'Khí gas hiện tại có an toàn không?', 'Vì sao quạt đang chạy?', 'Nhiệt độ bao nhiêu rồi?'];
const MAX_KEEP = 30;

const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Định dạng tối giản cho câu trả lời: **đậm**, danh sách gạch đầu dòng, xuống dòng
function format(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^\s*[-*•]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '<ul>$1</ul>')
    .replace(/<\/li>\s+<li>/g, '</li><li>')
    .replace(/\n/g, '<br>')
    .replace(/<br><ul>|<\/ul><br>/g, m => m.replace('<br>', ''));
}

export function createChatBot() {
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY)) ?? []; } catch {}
  let busy = false;

  const el = html(`
    <div class="cb">
      <section class="cb-panel" role="dialog" aria-label="Trợ lý hầm xe" hidden>
        <header class="cb-head">
          <span class="cb-ava"><i class="ph-fill ph-sparkle"></i></span>
          <div><strong>Trợ lý hầm xe</strong><small>Hỏi về trạng thái, cảm biến, cách dùng</small></div>
          <button type="button" class="cb-clear" title="Xoá cuộc trò chuyện" aria-label="Xoá cuộc trò chuyện"><i class="ph ph-trash"></i></button>
          <button type="button" class="cb-close" aria-label="Đóng"><i class="ph ph-x"></i></button>
        </header>
        <div class="cb-body" aria-live="polite"></div>
        <form class="cb-form">
          <textarea rows="1" maxlength="1000" placeholder="Nhập câu hỏi..." aria-label="Câu hỏi"></textarea>
          <button type="submit" class="cb-send" aria-label="Gửi"><i class="ph-fill ph-paper-plane-right"></i></button>
        </form>
      </section>
      <button type="button" class="cb-fab" aria-label="Mở trợ lý hầm xe" aria-expanded="false">
        <i class="ph-fill ph-chat-circle-dots"></i><i class="ph-bold ph-x"></i>
      </button>
    </div>`);

  const panel = $('.cb-panel', el), body = $('.cb-body', el), fab = $('.cb-fab', el);
  const form = $('.cb-form', el), input = $('textarea', el), send = $('.cb-send', el);

  const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-MAX_KEEP))); } catch {} };

  function render() {
    body.innerHTML = '';
    if (!history.length) {
      body.append(html(`
        <div class="cb-hello">
          <span class="cb-ava lg"><i class="ph-fill ph-sparkle"></i></span>
          <p>Xin chào! Mình là trợ lý của hầm xe. Mình đọc được số liệu cảm biến lúc này, bạn có thể hỏi:</p>
          <div class="cb-sugs">${SUGGEST.map(s => `<button type="button" class="cb-sug">${s}</button>`).join('')}</div>
          ${LIVE ? '' : '<p class="cb-note"><i class="ph ph-info"></i> Chatbot cần backend thật. Web đang chạy dữ liệu mô phỏng.</p>'}
        </div>`));
    }
    for (const m of history) {
      body.append(html(`<div class="cb-msg ${m.role === 'user' ? 'me' : m.error ? 'bot err' : 'bot'}">${m.role === 'user' ? esc(m.text).replace(/\n/g, '<br>') : format(m.text)}</div>`));
    }
    if (busy) body.append(html('<div class="cb-msg bot typing" aria-label="Đang trả lời"><span></span><span></span><span></span></div>'));
    body.scrollTop = body.scrollHeight;
  }

  async function ask(text) {
    text = text.trim();
    if (!text || busy) return;
    history.push({ role: 'user', text });
    busy = true;
    send.disabled = true;
    render();

    const res = LIVE
      ? await api('/api/chat', { method: 'POST', body: { messages: history.filter(m => !m.error).map(({ role, text: t }) => ({ role, text: t })) } })
      : { ok: false, data: { error: 'Chatbot cần backend thật (web đang chạy mô phỏng).' } };

    busy = false;
    send.disabled = false;
    history.push(res.ok ? { role: 'model', text: res.data.text } : { role: 'model', text: res.data.error ?? 'Có lỗi xảy ra', error: true });
    persist();
    render();
    input.focus();
  }

  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    el.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
    if (open) { render(); input.focus(); }
  }

  fab.addEventListener('click', () => toggle());
  $('.cb-close', el).addEventListener('click', () => toggle(false));
  $('.cb-clear', el).addEventListener('click', () => { history = []; persist(); render(); });
  body.addEventListener('click', e => { const s = e.target.closest('.cb-sug'); if (s) ask(s.textContent); });
  form.addEventListener('submit', e => { e.preventDefault(); const t = input.value; input.value = ''; grow(); ask(t); });
  // Enter gửi, Shift+Enter xuống dòng
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; };
  input.addEventListener('input', grow);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) toggle(false); });

  return { el };
}
