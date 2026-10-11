export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => root.querySelectorAll(sel);

// Tạo phần tử từ chuỗi HTML (lấy phần tử gốc đầu tiên)
export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}

// Chỉ ghi innerHTML khi nội dung đổi, tránh vẽ lại DOM mỗi giây
export function setHTML(el, str) {
  if (el._html === str) return;
  el._html = str;
  el.innerHTML = str;
}

export function setText(el, str) {
  str = String(str);
  if (el.textContent !== str) el.textContent = str;
}
