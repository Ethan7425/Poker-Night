// Small shared UI helpers: escaping, icons and the bottom sheet.
(function (PN) {
const { t } = PN;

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
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  cards: '<rect x="3.500" y="5" width="11" height="15" rx="2.500"/><path d="M17.500 7.500l1.800.5a2 2 0 0 1 1.400 2.400l-2 8"/><path d="M9 9.500c-3 2.500-3.500 5-1 5 .5 0 .8-.2 1-.5.2.3.5.5 1 .5 2.500 0 2-2.500-1-5z"/>',
  shuffle: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.700 0 2.800-1.200 3.700-2.700M13.300 9.700C14.200 8.200 15.300 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500"/>',
  spiral: '<path d="M12 12c0-1.500 2-1.500 2 .3 0 2.300-4.500 2.500-4.500-.8 0-4 7.500-4.500 7.500.8 0 5.700-10.500 6-10.500-.8 0-7.500 13.500-8 13.500 1"/>',
  burst: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.600 5.600l2.800 2.800M15.600 15.600l2.800 2.800M18.400 5.600l-2.800 2.800M8.400 15.600l-2.800 2.800"/>',
  tidy: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.700 3.100 3 7 3s7-1.300 7-3V7M5 12v5c0 1.700 3.100 3 7 3s7-1.300 7-3v-5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  chat: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
  send: '<path d="M4 12l16-8-5 16-3.500-6.500z"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',
  exit: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3 2"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

// Replaces the content of `node` only if it differs, so what is on screen keeps
// its animations and a button isn't swapped under a finger. Returns whether it
// changed. (Every drawing of an avatar has new ids: those don't count.)
function setHtml(node, html) {
  const key = html.replace(/\bav\d+/g, 'av');
  if (node.drawnHtml === key) return false;
  node.drawnHtml = key;
  node.innerHTML = html;
  return true;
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
      ${dismissible ? `<button class="icon-btn" data-sheet-close aria-label="${t('Close')}">${icon('close')}</button>` : ''}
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

// People who asked their phone for less motion get still screens.
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
PN.calm = () => motion.matches;
PN.escapeHtml = escapeHtml;
PN.icon = icon;
PN.setHtml = setHtml;
PN.openSheet = openSheet;

})(window.PN = window.PN || {});
