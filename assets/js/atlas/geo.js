// Land geometry: decodes the compact file, paints the Earth texture and builds hairlines.

export async function loadLand() {
  const res = await fetch(new URL('../../vendor/land.json', import.meta.url));
  if (!res.ok) throw new Error(`land.json ${res.status}`);
  const { step, land, borders } = await res.json();
  const decode = (flat) => {
    const line = [];
    let x = 0;
    let y = 0;
    for (let i = 0; i < flat.length; i += 2) {
      x += flat[i];
      y += flat[i + 1];
      line.push([x / step, y / step]);
    }
    return line;
  };
  return { land: land.map(decode), borders: borders.map(decode) };
}

/** Equirectangular canvas: azulene ocean, quiet land. Lines are drawn as geometry, so stay crisp. */
export function paintEarth(geo, width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width / 2;
  const g = canvas.getContext('2d');
  const sea = g.createLinearGradient(0, 0, 0, canvas.height);
  sea.addColorStop(0, '#183a62');
  sea.addColorStop(0.5, '#1d4d80');
  sea.addColorStop(1, '#183a62');
  g.fillStyle = sea;
  g.fillRect(0, 0, canvas.width, canvas.height);
  const x = (lng) => ((lng + 180) / 360) * canvas.width;
  const y = (lat) => ((90 - lat) / 180) * canvas.height;
  g.beginPath();
  for (const ring of geo.land) {
    const points = unwrap(ring);
    const [start] = points;
    const end = points[points.length - 1];
    // A ring that goes right round the world is Antarctica: close it over the pole.
    if (Math.abs(end[0] - start[0]) > 180) points.push([end[0], -90], [start[0], -90]);
    // Rings that cross the antimeridian are drawn again, shifted, to cover both edges.
    const west = points.some((p) => p[0] < -180);
    const east = points.some((p) => p[0] > 180);
    for (const shift of [0, west ? 360 : null, east ? -360 : null]) {
      if (shift === null) continue;
      points.forEach(([lng, lat], i) => (i ? g.lineTo(x(lng + shift), y(lat)) : g.moveTo(x(lng + shift), y(lat))));
      g.closePath();
    }
  }
  g.fillStyle = '#4a6c7e';
  g.fill('evenodd');
  return canvas;
}

/** Makes longitudes continuous, so a step over the antimeridian stays short. */
function unwrap(line) {
  let previous = line[0][0];
  return line.map(([lng, lat]) => {
    previous = lng + Math.round((previous - lng) / 360) * 360;
    return [previous, lat];
  });
}

export function toVector(lat, lng, radius = 1) {
  const a = (lat * Math.PI) / 180;
  const o = (lng * Math.PI) / 180;
  return [radius * Math.cos(a) * Math.sin(o), radius * Math.sin(a), radius * Math.cos(a) * Math.cos(o)];
}

/** Segment pairs for a set of lines, subdivided so long edges follow the sphere. */
export function lineVertices(lines, radius) {
  const out = [];
  for (const raw of lines) {
    const line = unwrap(raw);
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      // Skip the seams where polygons are cut at the antimeridian and the south pole.
      const seam = (v) => Math.abs((((v % 360) + 360) % 360) - 180) < 0.2;
      if ((seam(ax) && seam(bx)) || (ay < -89.8 && by < -89.8)) continue;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
      for (let s = 0; s < n; s++) {
        const p = s / n;
        const q = (s + 1) / n;
        out.push(...toVector(ay + (by - ay) * p, ax + (bx - ax) * p, radius));
        out.push(...toVector(ay + (by - ay) * q, ax + (bx - ax) * q, radius));
      }
    }
  }
  return new Float32Array(out);
}
