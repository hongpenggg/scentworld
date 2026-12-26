// The five layers: colour plus a shape, so hue is never the only difference.

export const LAYERS = [
  { id: 'nature', label: 'Nature', color: '#8FCB8A', path: 'M3 21C3 10 10 3 21 3c0 11-7 18-18 18Z' }, // leaf
  { id: 'food', label: 'Food', color: '#F0A24B', path: 'M2 9h20c0 6-4.5 11-10 11S2 15 2 9Z' }, // bowl
  { id: 'ingredients', label: 'Ingredients', color: '#F07C62', path: 'M12 2c4 6 7 9.5 7 13a7 7 0 0 1-14 0c0-3.5 3-7 7-13Z' }, // drop
  { id: 'culture', label: 'Culture', color: '#C9A6F2', path: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z' }, // star
  { id: 'urban', label: 'Urban', color: '#8CC4EA', path: 'M4 4h16v16H4Z' }, // block
];
export const layerById = new Map(LAYERS.map((l, i) => [l.id, { ...l, index: i }]));

export function glyphIcon(layerId, size = 12) {
  const ns = 'http://www.w3.org/2000/svg';
  const layer = layerById.get(layerId) || LAYERS[0];
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('at-glyph');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', layer.path);
  path.setAttribute('fill', layer.color);
  svg.append(path);
  return svg;
}

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
