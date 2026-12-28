/** One sticker for each vowel, a thing whose name begins with that sound, painted in the game's own colours. */
const ART: Readonly<Record<string, { name: string; shapes: string }>> = {
  a: {
    name: 'apple',
    shapes: `<path d="M50 33c-9-8-31-5-31 19 0 20 13 34 22 34 4 0 6-2 9-2s5 2 9 2c9 0 22-14 22-34 0-24-22-27-31-19z" fill="#ee4f3c"/>
      <path d="M69 31c8 6 9 32-13 53 2 1 2 2 4 2 9 0 21-14 21-34 0-13-5-19-12-21z" fill="#c23a34"/>
      <path d="M29 42c-5 5-5 14-3 20" stroke="#ff9c8a" stroke-width="6" stroke-linecap="round" fill="none"/>
      <path d="M50 35c0-8 1-13 4-18" stroke="#8a5a3a" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path d="M54 26c3-11 14-14 24-12-2 11-13 16-24 12z" fill="#8fb348"/><path d="M56 25c7-5 13-8 20-10" stroke="#5d7d35" stroke-width="2" fill="none"/>`,
  },
  i: {
    name: 'igloo',
    shapes: `<path d="M12 76c0-26 16-44 36-44s36 18 36 44z" fill="#e8f4f6"/><path d="M58 34c15 5 26 20 26 42H64c4-14 3-30-6-42z" fill="#b9d6e2"/>
      <path d="M15 62h30M20 48h54M42 32v16M28 48v14M58 34l3 14M72 48l3 14M66 62h17" stroke="#8fb5c8" stroke-width="3" fill="none"/>
      <path d="M36 78V68c0-9 6-15 14-15s14 6 14 15v10z" fill="#cfe6ee" stroke="#8fb5c8" stroke-width="3"/><path d="M42 78V69c0-6 3-9 8-9s8 3 8 9v9z" fill="#2f5f78"/>
      <path d="M8 76h84c1 6-4 9-10 9H18c-6 0-11-3-10-9z" fill="#ffffff"/><path d="M26 85h56c6 0 11-3 10-9H64c-8 6-24 8-38 9z" fill="#d3e6ee"/>`,
  },
  o: {
    name: 'octopus',
    shapes: `<path d="M27 58c-2 12-14 8-14 18 0 8 10 8 11 1M38 64c0 12-10 12-9 20 1 7 10 6 10-1M62 64c0 12 10 12 9 20-1 7-10 6-10-1M73 58c2 12 14 8 14 18 0 8-10 8-11 1M50 66v18" stroke="#e8743f" stroke-width="9" stroke-linecap="round" fill="none"/>
      <path d="M50 14c-18 0-29 13-29 29 0 14 9 27 29 27s29-13 29-27c0-16-11-29-29-29z" fill="#ff8f4a"/><path d="M62 17c13 5 17 16 17 26 0 14-9 27-29 27 18-8 24-32 12-53z" fill="#e8743f"/>
      <ellipse cx="33" cy="27" rx="7" ry="4" transform="rotate(-38 33 27)" fill="#ffc79a"/>
      <circle cx="40" cy="44" r="7.5" fill="#fff"/><circle cx="60" cy="44" r="7.5" fill="#fff"/><circle cx="41.500" cy="45" r="4" fill="#27221f"/><circle cx="58.500" cy="45" r="4" fill="#27221f"/>
      <path d="M43 56c4 5 10 5 14 0" stroke="#8f2a22" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="31" cy="54" r="4" fill="#ff6f6f" opacity=".6"/><circle cx="69" cy="54" r="4" fill="#ff6f6f" opacity=".6"/>`,
  },
  u: {
    name: 'umbrella',
    shapes: `<path d="M50 20v58c0 12 16 12 16 1" stroke="#8a5a3a" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M50 11v8" stroke="#8a5a3a" stroke-width="5" stroke-linecap="round"/>
      <path d="M9 56C9 32 27 16 50 16s41 16 41 40c-5-6-15-6-20 0-5-6-16-6-21 0-5-6-16-6-21 0-5-6-15-6-20 0z" fill="#3f95dc"/>
      <path d="M50 16C36 24 30 40 29 56c5-6 16-6 21 0 5-6 16-6 21 0-1-16-7-32-21-40z" fill="#ffd052"/><path d="M50 16c14 8 20 24 21 40 5-6 15-6 20 0 0-24-18-40-41-40z" fill="#2a6cb4"/>
      <path d="M50 16v40c5-6 16-6 21 0-1-16-7-32-21-40z" fill="#efb233"/>`,
  },
  e: {
    name: 'egg',
    shapes: `<path d="M50 12C34 12 22 38 22 57c0 18 12 30 28 30s28-12 28-30C78 38 66 12 50 12z" fill="#fff3dc"/><path d="M60 16c10 12 12 48-14 70 1 1 3 1 4 1 16 0 28-12 28-30 0-15-7-34-18-41z" fill="#ecd3a8"/>
      <path d="M34 34c3-6 7-10 11-12" stroke="#fffdf4" stroke-width="6" stroke-linecap="round" fill="none"/>
      <ellipse cx="42" cy="44" rx="5" ry="4" fill="#c98c5a"/><ellipse cx="61" cy="36" rx="3.500" ry="3" fill="#c98c5a"/><ellipse cx="60" cy="58" rx="5.500" ry="4.500" fill="#b5764a"/>
      <ellipse cx="33" cy="60" rx="3.500" ry="3" fill="#c98c5a"/><ellipse cx="46" cy="72" rx="4.500" ry="3.500" fill="#c98c5a"/><ellipse cx="68" cy="73" rx="3" ry="2.500" fill="#b5764a"/>`,
  },
};

/** The sticker with the white border it was cut out with. The pictures are ours, never a child's typing. */
export function stickerSvg(vowel: string): string {
  const art = ART[vowel];
  if (!art) return '';
  return `<svg viewBox="-2 -2 104 104" role="img" aria-label="${art.name}"><g fill="#fff" stroke="#fff" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">${art.shapes.replace(/ (stroke|stroke-width|fill|opacity)="[^"]*"/g, (all, key: string) => (key === 'fill' && all.includes('none') ? all : ''))}</g>${art.shapes}</svg>`;
}

export const stickerName = (vowel: string): string => ART[vowel]?.name ?? '';
