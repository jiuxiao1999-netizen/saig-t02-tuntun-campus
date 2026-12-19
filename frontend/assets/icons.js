/**
 * icon('compass', { active: true, size: 26, color: '#1D5EFF', label: '广场' })
 * icon('waveform', { color: 'white', animated: false })
 * Defaults to currentColor and decorative markup. Load design-tokens.css for motion.
 */
const paths = {
  home: 'M3 10 11 3.5q1-1 2 0L21 10v9q0 2-2 2h-4v-6H9v6H5q-2 0-2-2Z',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.8 7.2l-3 6.6-6.6 3 3-6.6Z',
  handshake: 'M5.5 14.8 2.7 12a5.3 5.3 0 0 1 7.5-7.5L12 6.1l1.9-1.7A5.3 5.3 0 0 1 21.4 12l-2.8 2.8M12 6.1 9 9a1.65 1.65 0 0 0 2.4 2.3l2-1.7 5.5 5.5a1.45 1.45 0 0 1-2 2l-2.7-2.6m2.8 2.7a1.5 1.5 0 0 1-2.3 1.9l-2.1-2.2m2.1 2.2q.1 2.1-2.3 1.8M5.1 15.6l1.3-1.3a1.3 1.3 0 0 1 1.9 1.8L7 17.4a1.3 1.3 0 0 1-1.9-1.8Zm2 1.8 1-1a1.3 1.3 0 0 1 1.9 1.8L9 19.3a1.3 1.3 0 0 1-1.9-1.9Zm1.9 2 1-1a1.3 1.3 0 0 1 1.9 1.8l-1 1a1.3 1.3 0 0 1-1.9-1.8Z',
  user: 'M16.6 6.6a4.6 4.6 0 1 1-9.2 0 4.6 4.6 0 1 1 9.2 0ZM3 19.6C3 15.7 7 13 12 13s9 2.7 9 6.6Q21 21 19.5 21h-15Q3 21 3 19.6Z',
  'shield-check': 'M12 2q4 2.6 9 3v6q0 7-9 11-9-4-9-11V5q5-.4 9-3ZM8 11.8l2.8 2.8 5.6-5.7',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Z',
  mic: 'M8.5 5.5a3.5 3.5 0 0 1 7 0V11a3.5 3.5 0 0 1-7 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-3 0h6',
  'plus-circle': 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h10m-5-5v10',
  compose: 'M12 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-6M9 15l.7-3.8 8.6-8.6a2.2 2.2 0 0 1 3.1 3.1l-8.6 8.6ZM16.8 4.2l3 3',
  menu: 'M3 5h18M3 12h18M3 19h18',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  ticket: 'M4 4h16q2 0 2 2v3a3 3 0 0 0 0 6v3q0 2-2 2H4q-2 0-2-2v-3a3 3 0 0 0 0-6V6q0-2 2-2ZM15 7v3m0 4v3',
  settings: 'M10 2h4l.7 2.5 2.2 1.2 2.5-.7 2 3.6-1.8 1.8v3.2l1.8 1.8-2 3.6-2.5-.7-2.2 1.2L14 22h-4l-.7-2.5-2.2-1.2-2.5.7-2-3.6 1.8-1.8v-3.2L2.6 8.6l2-3.6 2.5.7 2.2-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  heart: 'M12 21C9 18 2 14 2 9a5.5 5.5 0 0 1 10-3.3A5.5 5.5 0 0 1 22 9c0 5-7 9-10 12Z',
  diary: 'M5 3h15v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM6 3v18m3-12h8m-8 4h5',
  sliders: 'M3 5h5m4 0h9M3 12h11m4 0h3M3 19h5m4 0h9M12 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  workbench: 'M2 11 12 2l10 9M4 10v11h6v-7h4v7h6V10',
  orders: 'M8 5H5q-1.5 0-1.5 2v13q0 2 2 2h13q2 0 2-2V7q0-2-2-2H16M8 4q0-2 2-2h4q2 0 2 2v2H8ZM8 11h8m-8 5h5',
  'tuntun-face': 'M2 13C2 6 8 3 14 4c5 .8 7 4.5 6 9q3-1 2 2c-1 3-3.5 4-6 4C10 22 2 20 2 13ZM7 11v.6M15 10v.6m-6 1.6q2 2.7 4-.4',
  ledger: 'M20 7V5q0-2-2-2H5a2 2 0 0 0 0 4h16v14H5q-2 0-2-2V5m18 9h-5m0-.5v1',
  scale: 'M12 2v19m-6 0h12M3 6h18M5 6 1.5 16h7ZM19 6l-3.5 10h7ZM1.5 16q3.5 4 7 0m7 0q3.5 4 7 0',
  bell: 'M5 10a7 7 0 0 1 14 0v3q0 2 2 4v1H3v-1q2-2 2-4ZM12 3V1m-2 20q2 2 4 0',
  'chevron-down': 'M5 9l7 7 7-7',
  'chevron-right': 'M9 5l7 7-7 7',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-up': 'M5 15l7-7 7 7',
  'check-circle': 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7.5 12l3 3 6-6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  refresh: 'M21 9A9.3 9.3 0 0 0 4 7M21 4v5h-5M3 15a9.3 9.3 0 0 0 17 2M3 20v-5h5',
  users: 'M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM1 20q0-6 7-6t7 6ZM15 4a4 4 0 0 1 0 7m2 3q6 0 6 6h-5',
  star: 'M12 2l3.1 6.3 7 1-5.1 5 1.2 7L12 18l-6.2 3.3 1.2-7-5.1-5 7-1Z',
  receipt: 'M6 3h12q3 0 3 3v13q0 2-2 2H6q-3 0-3-3V6q0-3 3-3ZM7 9h10M7 14h6',
  'arrow-right': 'M3 12h18m-7-7 7 7-7 7',
  broadcast: 'M5 5q-7 7 0 14M8 8q-4 4 0 8M19 5q7 7 0 14m-3-11q4 4 0 8M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  edit: 'M4 20l1-5L17 3a2.83 2.83 0 0 1 4 4L9 19ZM15 5l4 4',
  send: 'M12 21V3M5 10l7-7 7 7',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'M4 12l5 5 11-11',
  location: 'M12 22S4 15 4 10a8 8 0 0 1 16 0c0 5-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  timeline: 'M12 21H5q-2 0-2-2V5q0-2 2-2h13q2 0 2 2v9M7 8h8M7 12h5M7 16h3M22 18a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM18 16v2l1 1',
};
paths['credit-shield'] = paths['shield-check'];

const filled = {
  home: paths.home,
  user: paths.user,
  compass: 'M23 12a11 11 0 1 1-22 0 11 11 0 1 1 22 0ZM18 6l-3.7 8.3L6 18l3.7-8.3ZM13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  handshake: 'M3.8 13.4 2 11.6C-2 6.3 4.6-.5 10 4l.9.8-3 3c-3 3.3 1.3 7.6 4.6 4.8l1-.9 4.5 4.5q.5 1.8-1.2 1.3l-3-3q-1.2-.3-1 1l2.6 2.8q.4 1.4-.9 1.1l-.7-.7q-.3-1.8-2-2.2-.5-1.7-2-2.1Q8.5 11 5.3 12ZM9.1 9 14 4.2C19.8-1 27 7 21.5 12.4l-2 2-6-5.9-2.7 2.4C9.3 12.1 7.9 10.1 9.1 9ZM4.3 15.1l1.6-1.6a1.1 1.1 0 0 1 1.6 1.6l-1.6 1.6a1.1 1.1 0 0 1-1.6-1.6Zm2.4 2.2 1.6-1.6a1.1 1.1 0 0 1 1.6 1.6l-1.6 1.6a1.1 1.1 0 0 1-1.6-1.6Zm2.4 2.3 1.6-1.6a1.1 1.1 0 0 1 1.6 1.6l-1.6 1.6a1.1 1.1 0 0 1-1.6-1.6Z',
  'shield-check': 'M12 1Q17 4 22 4v7q0 7-10 12Q2 18 2 11V4q5 0 10-3ZM6.5 12l4.3 4.3 7-7-1.6-1.6-5.4 5.4-2.7-2.7Z',
  'check-circle': 'M23 12a11 11 0 1 1-22 0 11 11 0 1 1 22 0ZM6 12l4.5 4.5 7.6-7.6-1.6-1.6-6 6-2.9-2.9Z',
  heart: paths.heart,
  star: paths.star,
};
filled['credit-shield'] = filled['shield-check'];

export const iconNames = Object.freeze([...Object.keys(paths), 'waveform']);

const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

function waveform(animated) {
  return [6, 13, 19, 12, 6].map((height, index) =>
    `<rect ${animated ? 'class="tt-wave-bar"' : ''} x="${(10 + 48 * index) / 10}" y="${12 - height / 2}" width="2.8" height="${height}" rx="1.4"/>`
  ).join('');
}

export function icon(name, opts = {}) {
  if (!iconNames.includes(name)) return '';
  const { active = false, filled: solid = active, animated = true, label, size = 24,
    color = 'currentColor', strokeWidth = 1.85, className = '' } = opts;
  const px = Number.isFinite(size) && size > 0 ? size : 24;
  const weight = Number.isFinite(strokeWidth) && strokeWidth > 0 ? strokeWidth : 1.85;
  const paint = /^(?:#[\da-f]{3,8}|[a-z]+|var\(--[\w-]+\)|(?:rgb|hsl)a?\([\d.,% /-]+\))$/i.test(color)
    ? escapeXml(color) : 'currentColor';
  const a11y = label ? `role="img" aria-label="${escapeXml(label)}"` : 'aria-hidden="true"';
  const wave = name === 'waveform';
  const fill = solid && filled[name];
  const style = wave || fill ? `fill="${paint}" fill-rule="evenodd" stroke="none"`
    : `fill="none" stroke="${paint}" stroke-width="${weight}"`;
  const body = wave ? waveform(animated) : `<path d="${fill || paths[name]}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tt-icon tt-icon-${name} ${escapeXml(className)}" width="${px}" height="${px}" viewBox="0 0 24 24" ${a11y} focusable="false" ${style} stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

export default icon;
