/** Small inline line icons (24×24, stroke = currentColor). */
const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

export const Icon = {
  inspect: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 4l7 16 2.2-6.8L20 11z" /></svg>,
  build: () => <svg viewBox="0 0 24 24" {...P}><path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" /></svg>,
  demolish: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
  layers: () => <svg viewBox="0 0 24 24" {...P}><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" /></svg>,
  chart: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  star: () => <svg viewBox="0 0 24 24" {...P}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>,
  menu: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 6h16M4 12h16M4 18h16" /></svg>,
  bell: () => <svg viewBox="0 0 24 24" {...P}><path d="M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4" /></svg>,
  pause: () => <svg viewBox="0 0 24 24" {...P}><path d="M9 5v14M15 5v14" /></svg>,
  play: () => <svg viewBox="0 0 24 24" {...P}><path d="M7 5l12 7-12 7z" /></svg>,
  close: () => <svg viewBox="0 0 24 24" {...P}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  check: () => <svg viewBox="0 0 24 24" {...P}><path d="M5 12l5 5 9-10" /></svg>,
  undo: () => <svg viewBox="0 0 24 24" {...P}><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></svg>,
  cloud: () => <svg viewBox="0 0 24 24" {...P}><path d="M7 18h10a4 4 0 00.5-8A6 6 0 006 9.5 4.3 4.3 0 007 18z" /></svg>,
  move: () => <svg viewBox="0 0 24 24" {...P}><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></svg>,
  clean: () => <svg viewBox="0 0 24 24" {...P}><path d="M14 3l-4 9M7 12h8l2 9H5zM9 16v5M13 16v5" /></svg>,
  news: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 12h7M7 15h4" /></svg>,
  horseshoe: () => <svg viewBox="0 0 24 24" {...P}><path d="M7 20 C3.5 16 3.5 7.5 7 5 C9 3.6 15 3.6 17 5 C20.5 7.5 20.5 16 17 20" /><path d="M5.6 20 h3 M15.4 20 h3" /><circle cx="6.3" cy="10" r="0.6" /><circle cx="17.7" cy="10" r="0.6" /><circle cx="6.8" cy="14.5" r="0.6" /><circle cx="17.2" cy="14.5" r="0.6" /></svg>,
  paw: () => <svg viewBox="0 0 24 24" {...P}><ellipse cx="12" cy="16" rx="4.2" ry="3.4" /><circle cx="6" cy="10.5" r="1.8" /><circle cx="9.6" cy="6.6" r="1.8" /><circle cx="14.4" cy="6.6" r="1.8" /><circle cx="18" cy="10.5" r="1.8" /></svg>,
  season: () => <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  site: () => <svg viewBox="0 0 24 24" {...P}><path d="M2 20h20M4 20V9h5v11M15 20V4h5v16M9 13h6" /></svg>,
  turnL: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 4v6h6M4.5 10A8 8 0 1112 20" /></svg>,
  turnR: () => <svg viewBox="0 0 24 24" {...P}><path d="M20 4v6h-6M19.5 10A8 8 0 1012 20" /></svg>,
  follow: () => <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>,
};
