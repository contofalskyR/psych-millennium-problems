// "Share" row: plain links to each network's own share page. No widgets,
// no outside scripts: nothing loads from Bluesky, X or LinkedIn until a
// visitor clicks, and then only in a new tab. Pure, tested in tests/share.test.mjs.

// encodeURIComponent leaves ' ( ) * ! alone; escape them too, so no mail app or network misreads them.
const enc = (s) => encodeURIComponent(s).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** [{ key, label, href }] for one page. `text` is the pre-filled sentence; `url` the page's canonical address. */
export function shareLinks({ url, text, subject }) {
  const both = `${text} ${url}`;
  return [
    { key: 'bluesky', label: 'Bluesky', href: `https://bsky.app/intent/compose?text=${enc(both)}` },
    { key: 'x', label: 'X', href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    // LinkedIn takes only the address; it shows the page's own preview.
    { key: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { key: 'email', label: 'Email', href: `mailto:?subject=${enc(subject)}&body=${enc(both)}` },
  ];
}

/** The device's own share sheet: only on touch screens whose browser has one. */
export function offerDeviceShare(nav, matchMedia) {
  return !!(nav && typeof nav.share === 'function' && matchMedia && matchMedia('(pointer: coarse)').matches);
}
