import './Tabs.css';

/**
 * Thanh tab. Mỗi tab có thể có nhãn đếm (badge) tính từ state.
 * Tab có inTabs: false (ví dụ Cài đặt) không hiện trên thanh, mở từ nơi khác.
 * @param {Array<{id, label, icon, inTabs?, badge?: (state) => ({text, kind?}) | null}>} tabs
 * @param {(id: string) => void} onSelect
 */
export function createTabs(tabs, onSelect) {
  const el = document.createElement('nav');
  el.className = 'tabs';
  el.setAttribute('role', 'tablist');
  el.setAttribute('aria-label', 'Khu vực theo dõi');

  const items = tabs.filter(t => t.inTabs !== false).map(t => {
    const b = document.createElement('button');
    b.className = 'tab';
    b.setAttribute('role', 'tab');
    b.innerHTML = `<i class="ph ph-${t.icon}"></i>${t.label}<span class="cnt num" hidden></span>`;
    b.addEventListener('click', () => onSelect(t.id));
    el.append(b);
    return { ...t, b, cnt: b.querySelector('.cnt') };
  });

  return {
    el,
    setActive(id) {
      items.forEach(({ id: tid, b }) => {
        const on = tid === id;
        b.setAttribute('aria-selected', on);
        if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
      });
    },
    update(state) {
      items.forEach(({ badge, cnt }) => {
        const v = badge?.(state);
        cnt.hidden = !v;
        if (!v) return;
        cnt.textContent = v.text;
        cnt.className = 'cnt num' + (v.kind ? ' ' + v.kind : '');
      });
    },
  };
}
