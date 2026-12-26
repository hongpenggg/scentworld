// Scent postcards: drawn on a canvas so they can be saved as an image.
import { getNoteFamily, familyColors } from '../library.js';
import { basisBadge, sourceList } from '../evidence.js';
import { toast } from '../store.js';
import { el } from './ui.js';

const W = 1500;
const H = 1000;

const fonts = () => Promise.all([
  document.fonts.load('400 100px "Young Serif"', 'Aa'),
  document.fonts.load('500 30px "Hanken Grotesk"', 'Aa'),
]).catch(() => {});

function seeded(text) {
  let seed = [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Text wrapped to a width; returns the y after the last line. */
function wrapText(g, text, x, y, width, lineHeight, maxLines) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const candidate = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (g.measureText(candidate).width <= width || !lines[lines.length - 1]) lines[lines.length - 1] = candidate;
    else lines.push(word);
  }
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[,.;:]?\s*\S*$/, '')}…`;
  }
  lines.forEach((line, i) => g.fillText(line, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

/** One ribbon of scent: a filled shape that widens, curls and thins as it rises. */
function ribbon(g, random, x, base, height, width, color) {
  const steps = 60;
  const phase = random() * 6;
  const swing = 30 + random() * 70;
  const lean = (random() - 0.5) * 220;
  const turns = 1.6 + random() * 1.6;
  const spine = (t) => x + Math.sin(phase + t * turns * Math.PI) * swing * t + lean * t * t;
  for (let pass = 0; pass < 3; pass++) {
    const spread = width * [3.2, 1.6, 0.42][pass];
    const fade = g.createLinearGradient(0, base, 0, base - height);
    const strong = ['60', 'a8', 'ff'][pass];
    fade.addColorStop(0, `${color}00`);
    fade.addColorStop(0.2, `${color}${strong}`);
    fade.addColorStop(1, `${color}00`);
    g.fillStyle = fade;
    g.beginPath();
    for (let i = 0; i <= steps * 2 + 1; i++) {
      const back = i > steps;
      const t = (back ? steps * 2 + 1 - i : i) / steps;
      const half = (spread / 2) * (0.12 + Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)) * (0.5 + t))
        * (0.7 + 0.3 * Math.sin(phase * 3 + t * 11));
      const px = spine(t) + (back ? half : -half);
      const py = base - height * t;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.fill();
  }
}

/** Plate with a perforated edge holding a small graticule and the city's position. */
function stamp(g, place, x, y, w, h) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(0.035);
  g.translate(-w / 2, -h / 2);
  g.fillStyle = '#F2F5F4';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#10233A';
  for (let i = 0; i <= w; i += w / 9) {
    for (const py of [0, h]) {
      g.beginPath();
      g.arc(i, py, 9, 0, 7);
      g.fill();
    }
  }
  for (let j = h / 11; j < h; j += h / 11) {
    for (const px of [0, w]) {
      g.beginPath();
      g.arc(px, j, 9, 0, 7);
      g.fill();
    }
  }
  g.fillStyle = '#1d4d80';
  g.fillRect(20, 20, w - 40, h - 40);
  const cx = w / 2;
  const cy = h / 2 - 8;
  const r = w * 0.31;
  g.strokeStyle = '#A9BCCB';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(cx, cy, r, 0, 7);
  g.stroke();
  for (const k of [0.34, 0.72]) {
    g.beginPath();
    g.ellipse(cx, cy, r * k, r, 0, 0, 7);
    g.stroke();
  }
  for (const k of [-0.5, 0, 0.5]) {
    g.beginPath();
    g.moveTo(cx - r * Math.cos(Math.asin(k)), cy + r * k);
    g.lineTo(cx + r * Math.cos(Math.asin(k)), cy + r * k);
    g.stroke();
  }
  if (place) {
    g.fillStyle = '#F0A24B';
    g.beginPath();
    g.arc(cx, cy - Math.sin((place.lat * Math.PI) / 180) * r, 11, 0, 7);
    g.fill();
    g.fillStyle = '#F2F5F4';
    g.font = '500 22px "Hanken Grotesk", sans-serif';
    g.textAlign = 'center';
    const ns = `${Math.abs(place.lat).toFixed(1)}° ${place.lat >= 0 ? 'N' : 'S'}`;
    const ew = `${Math.abs(place.lng).toFixed(1)}° ${place.lng >= 0 ? 'E' : 'W'}`;
    g.fillText(`${ns}  ${ew}`, cx, h - 38);
  }
  g.restore();
}

export function drawPostcard(canvas, card, place) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const random = seeded(card.id);
  g.fillStyle = '#10233A';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(169,188,203,${0.12 + random() * 0.4})`;
    g.fillRect(random() * W, random() * H * 0.6, 2, 2);
  }
  const colors = (card.notes.length ? card.notes : ['']).map((n) => familyColors[getNoteFamily(n)]);
  // The Earth's limb, so the plumes rise from somewhere.
  const limb = 700;
  const radius = 2600;
  g.save();
  g.shadowColor = '#4a8fd0';
  g.shadowBlur = 50;
  g.fillStyle = '#1d4d80';
  g.beginPath();
  g.arc(W / 2, limb + radius, radius, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.globalCompositeOperation = 'screen';
  const count = Math.max(3, colors.length);
  for (let i = 0; i < count; i++) {
    const color = colors[i % colors.length];
    const x = 520 + (i / (count - 1)) * 640 + (random() - 0.5) * 90;
    ribbon(g, random, x, limb + 30, 430 + random() * 210, 70 + random() * 40, color);
    ribbon(g, random, x + (random() - 0.5) * 80, limb + 20, 250 + random() * 200, 34 + random() * 26, color);
    const glow = g.createRadialGradient(x, limb + 14, 0, x, limb + 14, 60);
    glow.addColorStop(0, `${color}dd`);
    glow.addColorStop(1, `${color}00`);
    g.fillStyle = glow;
    g.fillRect(x - 60, limb - 46, 120, 120);
  }
  g.globalCompositeOperation = 'source-over';

  stamp(g, place, W - 290, 70, 210, 270);
  // Postmark ring over the stamp's corner.
  g.strokeStyle = 'rgba(242,245,244,0.55)';
  g.lineWidth = 3;
  for (const r of [78, 64]) {
    g.beginPath();
    g.arc(W - 300, 340, r, 0, 7);
    g.stroke();
  }
  g.fillStyle = 'rgba(242,245,244,0.8)';
  g.textAlign = 'center';
  g.font = '400 24px "Young Serif", serif';
  g.fillText(card.country.length > 11 ? (place?.iso2 || '') : card.country, W - 300, 348);

  g.textAlign = 'left';
  g.fillStyle = '#F2F5F4';
  let size = 132;
  do {
    g.font = `400 ${size}px "Young Serif", Georgia, serif`;
    size -= 4;
  } while (g.measureText(card.city).width > 720 && size > 60);
  g.fillText(card.city, 80, 190);
  g.fillStyle = '#A9BCCB';
  g.font = '500 44px "Hanken Grotesk", sans-serif';
  g.fillText(card.country, 84, 268);

  g.fillStyle = '#F2F5F4';
  g.font = '400 52px "Young Serif", Georgia, serif';
  g.fillText(card.title, 80, 788, W - 160);
  g.fillStyle = '#d6e2ec';
  g.font = '400 30px "Hanken Grotesk", sans-serif';
  wrapText(g, card.text, 80, 842, 920, 42, 3);
  card.notes.slice(0, 5).forEach((note, i) => {
    const y = 826 + i * 33;
    g.fillStyle = familyColors[getNoteFamily(note)];
    g.fillRect(1060, y - 19, 44, 22);
    g.fillStyle = '#F2F5F4';
    g.font = '500 26px "Hanken Grotesk", sans-serif';
    g.fillText(note, 1120, y, 300);
  });
  g.fillStyle = '#A9BCCB';
  g.font = '500 20px "Hanken Grotesk", sans-serif';
  g.textAlign = 'right';
  g.fillText('ScentWorld Atlas', W - 80, 760);
}

export function postcardIndex(ctx, cards) {
  const items = cards.map((card) => {
    const canvas = el('canvas', { 'aria-hidden': 'true' });
    return {
      card, canvas,
      node: el('li', {}, el('a', { href: `#explore/postcards/${card.id}` }, canvas,
        el('span', { class: 'visually-hidden', text: `${card.city}, ${card.country}` }))),
    };
  });
  const node = el('article', {},
    el('h2', { tabindex: '-1', text: 'Scent postcards' }),
    el('p', { text: 'A city in a handful of smells. Open one to save or share it.' }),
    el('ul', { class: 'at-cards' }, items.map((i) => i.node)));
  fonts().then(() => items.forEach((i) => drawPostcard(i.canvas, i.card, ctx.model.byId.get(i.card.placeId))));
  return { node, title: 'Scent postcards', update() {} };
}

export function postcardView(ctx, card) {
  const place = ctx.model.byId.get(card.placeId);
  const canvas = el('canvas', {
    class: 'at-postcard', role: 'img',
    'aria-label': `Postcard from ${card.city}: ${card.title}. ${card.text} Notes: ${card.notes.join(', ')}.`,
  });
  fonts().then(() => drawPostcard(canvas, card, place));
  const fileName = `scent-postcard-${card.id}.png`;
  const url = () => new URL(`#explore/postcards/${card.id}`, location.href.split(/[?#]/)[0]).href;

  const download = () => canvas.toBlob((blob) => {
    if (!blob) return toast('The image could not be made in this browser.');
    const link = el('a', { href: URL.createObjectURL(blob), download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast('Postcard saved.');
  });
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: `A scent postcard from ${card.city}`, text: card.title, url: url() });
      } else {
        await navigator.clipboard.writeText(url());
        toast('Link copied.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') toast(`Copy this link to share it: ${url()}`);
    }
  };

  const node = el('article', {},
    el('p', {}, el('a', { href: '#explore/postcards', text: 'All postcards' })),
    el('h2', { tabindex: '-1', text: `${card.city}, ${card.country}` }),
    canvas,
    el('div', { class: 'at-actions' },
      el('button', { type: 'button', class: 'btn-primary', text: 'Download the image', onclick: download }),
      el('button', { type: 'button', class: 'btn', text: navigator.share ? 'Share' : 'Copy link', onclick: share }),
      place ? el('a', { class: 'btn', href: `#explore/place/${place.id}`, text: `Visit ${place.name}` }) : null),
    el('h3', { text: card.title }),
    el('p', { class: 'at-story', text: card.text }),
    el('p', {}, basisBadge(card.basis)),
    el('h3', { text: 'Sources' }),
    sourceList(card.src, ctx.sources));
  return { node, title: `Postcard from ${card.city}`, update() {} };
}
