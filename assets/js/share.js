// The share panel's links: plain links to each network's own share page. No
// widgets, no outside scripts: nothing loads from any network until a visitor
// clicks, and then only in a new tab. Pure; tested in tests/share.test.mjs.
// (Copy link, and the device's own share sheet on phones, are buttons added
// in assets/js/common.js.)

// encodeURIComponent leaves ' ( ) * ! alone; escape them too, so no mail app or network misreads them.
const enc = (s) => encodeURIComponent(s).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * [{ key, label, href }] in the panel's order, after Copy link.
 * text: the pre-filled sentence; url: the page's canonical address;
 * title: the page title (Reddit's post title); subject: the email subject.
 */
export function shareLinks({ url, text, title, subject }) {
  const both = `${text} ${url}`;
  return [
    { key: 'email', label: 'Email', href: `mailto:?subject=${enc(subject)}&body=${enc(both)}` },
    // Facebook and LinkedIn take only the address and show the page's own preview.
    { key: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { key: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${enc(both)}` },
    { key: 'bluesky', label: 'Bluesky', href: `https://bsky.app/intent/compose?text=${enc(both)}` },
    { key: 'x', label: 'X', href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    { key: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { key: 'threads', label: 'Threads', href: `https://www.threads.com/intent/post?text=${enc(both)}` },
    { key: 'reddit', label: 'Reddit', href: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(title)}` },
  ];
}

/** The device's own share sheet: only on touch screens whose browser has one. */
export function offerDeviceShare(nav, matchMedia) {
  return !!(nav && typeof nav.share === 'function' && matchMedia && matchMedia('(pointer: coarse)').matches);
}
