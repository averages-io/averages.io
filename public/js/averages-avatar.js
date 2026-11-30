// AveragesAvatar.
(function () {
  'use strict';
  if (window.AveragesAvatar) return;

  // [top, bottom] of each gradient. White on the top color: 4.62 to 4.67:1; on the bottom: 6.2 to 6.9:1.
  const PALETTE = [
    ['#BE534C', '#B2322A'], // red
    ['#AA6330', '#9A4509'], // orange
    ['#956E29', '#815200'], // amber
    ['#6B7B39', '#4F6113'], // olive
    ['#418255', '#1D6A34'], // green
    ['#31807C', '#096863'], // teal
    ['#307D98', '#096484'], // cyan
    ['#4973C4', '#2658B9'], // blue
    ['#686AC9', '#4B4EBF'], // indigo
    ['#8B5FC2', '#7541B6'], // purple
    ['#A856A1', '#983590'], // magenta
    ['#BB4F7A', '#AF2E60'], // pink
    ['#6E7582', '#535B6B'], // slate
    ['#916D56', '#7C5136'], // brown
  ];
  // No name at all: a plain grey.
  const NOBODY = ['#A5ABB8', '#858994'];
  const TITLE = /^(?:mr|mrs|ms|mx|miss|dr|sr|sra|srta|prof|coach|nurse|mme|mlle|herr|frau)\.?\s+/i;

  /** The name without a title, spaces tidied. */
  function clean(name) {
    return String(name == null ? '' : name).replace(/\s+/g, ' ').trim().replace(TITLE, '').trim();
  }
  function words(name) {
    return clean(name).split(/[\s,]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  }
  /** First and last initials (one when there's one word), at most two letters, always uppercase. */
  function initials(name) {
    const w = words(name);
    if (!w.length) return '';
    const first = (s) => Array.from(s)[0] || '';
    return (first(w[0]) + (w.length > 1 ? first(w[w.length - 1]) : '')).toUpperCase();
  }
  /** FNV-1a: the same name always lands on the same color. */
  function hash(s) {
    let h = 0x811c9dc5;
    for (const ch of s) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }
  /**
   * Who the color belongs to: the family name, in lower case. "Sam Rivera", "Mr. Rivera", "Rivera, Sam" and "S. Rivera"
   * are the same person in different lists, so they get the same color everywhere.
   */
  function key(name) {
    const raw = clean(name);
    const comma = raw.indexOf(',');
    const w = words(comma > 0 ? raw.slice(0, comma) : raw);   // "Last, First": the part before the comma
    return w.length ? (comma > 0 ? w[0] : w[w.length - 1]).toLowerCase() : '';
  }
  function pair(name) {
    const k = key(name);
    return k ? PALETTE[hash(k) % PALETTE.length] : NOBODY;
  }
  /** The same color as a hue (0 to 359), for the pages that draw soft pastel avatars from a hue. */
  function hue(name) {
    const hex = pair(name)[1], r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 230;   // grey: a cool slate
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }
  function background(name) {
    const [top, bottom] = pair(name);
    return `linear-gradient(180deg, ${top}, ${bottom})`;
  }
  function color(name) {
    return pair(name)[1];
  }
  /** Fills a default avatar: its color and initials, white. Leaves the element's own size and font alone. */
  function paint(el, name) {
    if (!el) return;
    el.style.backgroundImage = background(name);
    el.style.backgroundColor = color(name);
    el.style.color = '#fff';
    el.textContent = initials(name);
  }

  window.AveragesAvatar = { initials, background, color, paint, hue, key, PALETTE };
})();
