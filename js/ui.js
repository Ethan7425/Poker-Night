// Small shared UI helpers: escaping, icons and the bottom sheet.
(function (PN) {

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>',
  table: '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 3.5h.01M16 3.5h.01M8 20.5h.01M16 20.5h.01"/>',
  list: '<circle cx="5" cy="6" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="18" r="1.6"/><path d="M10.5 6H20M10.5 12H20M10.5 18H20"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

// Opens a modal bottom sheet and returns { el, body, close }. Escape and
// tapping the backdrop close it unless `dismissible` is false.
function openSheet({ title, subtitle = '', className = '', dismissible = true, onClose }) {
  const el = document.createElement('dialog');
  el.className = `sheet ${className}`;
  el.setAttribute('aria-label', title);
  el.innerHTML = `
    <div class="sheet__head">
      <div>
        <h2 class="sheet__title">${escapeHtml(title)}</h2>
        ${subtitle ? `<div class="sheet__subtitle">${escapeHtml(subtitle)}</div>` : ''}
      </div>
      ${dismissible ? `<button class="icon-btn" data-sheet-close aria-label="Close">${icon('close')}</button>` : ''}
    </div>
    <div class="sheet__body"></div>
  `;
  document.body.appendChild(el);
  const close = () => el.close();
  el.addEventListener('close', () => { el.remove(); if (onClose) onClose(); });
  el.addEventListener('cancel', (e) => { if (!dismissible) e.preventDefault(); });
  el.addEventListener('click', (e) => { if (dismissible && e.target === el) close(); });
  el.querySelector('[data-sheet-close]')?.addEventListener('click', close);
  el.showModal();
  return { el, body: el.querySelector('.sheet__body'), close };
}

PN.escapeHtml = escapeHtml;
PN.icon = icon;
PN.openSheet = openSheet;

})(window.PN = window.PN || {});
