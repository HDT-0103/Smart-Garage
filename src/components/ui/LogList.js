// Danh sách sự kiện, có thể giới hạn số dòng và lọc theo nhóm
import './LogList.css';
import { fmtTime } from '../../utils/format.js';
import { setHTML } from '../../utils/dom.js';

/**
 * @param {object} [o]
 * @param {number} [o.limit]                    số dòng tối đa
 * @param {(e) => boolean} [o.filter]           điều kiện lọc
 * @param {string} [o.empty]                    chữ khi không có sự kiện
 * @param {boolean} [o.scroll]                  cho phép cuộn khi dài
 * @param {boolean} [o.timeline]                vẽ dạng dòng thời gian, sự kiện mới trượt vào
 */
export function createLogList(o = {}) {
  const el = document.createElement('ul');
  el.className = 'log' + (o.scroll ? ' scroll' : '') + (o.timeline ? ' timeline' : '');
  const shown = new WeakSet();
  let firstPaint = true;
  let filter = o.filter ?? (() => true);

  function update(state) {
    let list = state.log.filter(filter);
    if (o.limit) list = list.slice(0, o.limit);
    setHTML(el, list.length
      ? list.map(e => {
        const fresh = !firstPaint && !shown.has(e);
        shown.add(e);
        return `<li class="${e.kind || 'info'}${fresh ? ' new' : ''}"><span class="li-ico ${e.kind}"><i class="ph-bold ph-${e.icon}"></i></span><span class="msg">${e.msg}</span><span class="t num">${fmtTime(e.t)}</span></li>`;
      }).join('')
      : `<li class="empty-log">${o.empty ?? 'Chưa có sự kiện nào'}</li>`);
    if (list.length) firstPaint = false;
  }

  return { el, update, setFilter(fn) { filter = fn; } };
}
