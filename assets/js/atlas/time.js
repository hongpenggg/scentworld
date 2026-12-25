// Pure time and sun functions. No DOM: also imported by the Node unit tests.

const ANCHORS = [6, 12, 18, 24]; // dawn, midday, dusk, night
const wrap = (h) => ((h % 24) + 24) % 24;

/** Strength (0 to 3) at a local hour, linearly interpolated between the four anchors. */
export function strengthAt(day, hour) {
  const h = wrap(hour);
  // Position measured from dawn, so night (24) to dawn (6) wraps cleanly.
  const t = wrap(h - ANCHORS[0]) / 6;
  const i = Math.floor(t) % 4;
  const f = t - Math.floor(t);
  return day[i] + (day[(i + 1) % 4] - day[i]) * f;
}

const formatters = new Map();
function formatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formatters.set(tz, f);
  }
  return f;
}

function wallClock(date, tz) {
  const parts = {};
  for (const { type, value } of formatter(tz).formatToParts(date)) parts[type] = Number(value);
  return parts;
}

/** Milliseconds that the zone is ahead of UTC at the given instant. */
function offsetAt(date, tz) {
  const p = wallClock(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Local time of day in a zone, as fractional hours from 0 up to 24. */
export function localHour(date, tz) {
  const p = wallClock(date, tz);
  return (p.hour % 24) + p.minute / 60 + p.second / 3600;
}

/** The instant at which the zone's clock reads `hour` on the local day that contains `baseDate`. */
export function instantFor(tz, hour, baseDate = new Date()) {
  const p = wallClock(baseDate, tz);
  const wanted = Date.UTC(p.year, p.month - 1, p.day) + Math.round(hour * 3600) * 1000;
  let t = wanted - offsetAt(new Date(wanted), tz);
  t = wanted - offsetAt(new Date(t), tz); // second pass settles days with a clock change
  return new Date(t);
}

/** Point on Earth where the sun is directly overhead (NOAA low-precision series). */
export function subsolarPoint(date) {
  const rad = Math.PI / 180;
  const century = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  const meanLong = (280.46646 + century * (36000.76983 + century * 0.0003032)) % 360;
  const anomaly = (357.52911 + century * (35999.05029 - 0.0001537 * century)) * rad;
  const eccentricity = 0.016708634 - century * (0.000042037 + 0.0000001267 * century);
  const centre = Math.sin(anomaly) * (1.914602 - century * (0.004817 + 0.000014 * century))
    + Math.sin(2 * anomaly) * (0.019993 - 0.000101 * century)
    + Math.sin(3 * anomaly) * 0.000289;
  const omega = (125.04 - 1934.136 * century) * rad;
  const apparent = (meanLong + centre - 0.00569 - 0.00478 * Math.sin(omega)) * rad;
  const obliquity = (23 + (26 + (21.448 - century * (46.815 + century * (0.00059 - century * 0.001813))) / 60) / 60
    + 0.00256 * Math.cos(omega)) * rad;
  const lat = Math.asin(Math.sin(obliquity) * Math.sin(apparent)) / rad;
  const y = Math.tan(obliquity / 2) ** 2;
  const l = meanLong * rad;
  const eqTime = 4 / rad * (y * Math.sin(2 * l) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * l)
    - 0.5 * y * y * Math.sin(4 * l) - 1.25 * eccentricity ** 2 * Math.sin(2 * anomaly)); // minutes
  const utcMinutes = wrap(date.getTime() / 3600000) * 60;
  let lng = -(utcMinutes + eqTime - 720) / 4;
  lng = ((lng + 540) % 360) - 180;
  return { lat, lng };
}
