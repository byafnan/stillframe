const base = (body: string, size = 16) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  film: (s = 16) =>
    base(
      '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M9 5v14M15 5v14M3 12h18"/>',
      s,
    ),
  play: (s = 18) =>
    `<svg class="icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.2-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6Z"/></svg>`,
  pause: (s = 18) =>
    `<svg class="icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>`,
  stepBack: (s = 16) =>
    base('<path d="M6 6v12"/><path d="M18 6l-8 6 8 6V6z"/>', s),
  stepForward: (s = 16) =>
    base('<path d="M18 6v12"/><path d="M6 6l8 6-8 6V6z"/>', s),
  fastBack: (s = 16) =>
    base('<path d="M12 6l-7 6 7 6V6z"/><path d="M19 6l-7 6 7 6V6z"/>', s),
  fastForward: (s = 16) =>
    base('<path d="M5 6l7 6-7 6V6z"/><path d="M12 6l7 6-7 6V6z"/>', s),
  download: (s = 15) =>
    base('<path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/>', s),
  copy: (s = 15) =>
    base(
      '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/>',
      s,
    ),
  folder: (s = 15) =>
    base('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>', s),
  upload: (s = 28) =>
    base(
      '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 15V9"/><path d="M9 12l3-3 3 3"/>',
      s,
    ),
  sun: (s = 15) =>
    base(
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
      s,
    ),
  moon: (s = 15) =>
    base('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a7 7 0 1 0 11 11z"/>', s),
  keyboard: (s = 15) =>
    base(
      '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7 14h10"/>',
      s,
    ),
  refresh: (s = 14) =>
    base('<path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5"/><path d="M20 4v4.5h-4.5"/>', s),
  close: (s = 15) => base('<path d="M6 6l12 12M18 6L6 18"/>', s),
  alert: (s = 15) =>
    base('<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>', s),
  monitor: (s = 15) =>
    base('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', s),
  record: (s = 14) =>
    `<svg class="icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/></svg>`,
  stop: (s = 14) =>
    `<svg class="icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`,
};
