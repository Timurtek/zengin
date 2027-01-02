/** Where a place on the globe falls on the two sheets in shapes.ts. Written out, so that no map library is needed. */
type Sheet = [x: number, y: number];

const RAD = Math.PI / 180;

/** Albers' equal-area cone: a state is as large on paper as it is on the ground. */
function cone(south: number, north: number, turn: number, center: Sheet, scale: number, move: Sheet): (lon: number, lat: number) => Sheet {
  const s = Math.sin(south * RAD);
  const n = (s + Math.sin(north * RAD)) / 2;
  const c = 1 + s * (2 * n - s);
  const r0 = Math.sqrt(c) / n;
  const raw = (x: number, y: number): Sheet => {
    const r = Math.sqrt(c - 2 * n * Math.sin(y)) / n;
    return [r * Math.sin(x * n), r0 - r * Math.cos(x * n)];
  };
  const [cx, cy] = raw(center[0] * RAD, center[1] * RAD);
  return (lon, lat) => {
    const [x, y] = raw((lon + turn) * RAD, lat * RAD);
    return [move[0] + scale * (x - cx), move[1] - scale * (y - cy)];
  };
}

const K = 1300;
const lower = cone(29.5, 45.5, 96, [-0.6, 38.7], K, [487.5, 305]);
const alaska = cone(55, 65, 154, [-2, 58.5], K * 0.35, [487.5 - 0.307 * K, 305 + 0.201 * K]);
const hawaii = cone(8, 18, 157, [-3, 19.9], K, [487.5 - 0.205 * K, 305 + 0.212 * K]);

/** Null for a place outside the fifty states. */
export function onUsSheet(lat: number, lon: number): Sheet | null {
  if (lat >= 51 && lat <= 72 && lon >= -180 && lon <= -129) return alaska(lon, lat);
  if (lat >= 18.5 && lat <= 22.5 && lon >= -161 && lon <= -154) return hawaii(lon, lat);
  return lat >= 24 && lat <= 49.6 && lon >= -125 && lon <= -66.5 ? lower(lon, lat) : null;
}

/** The Natural Earth projection. Null for what is not a place on the globe, or is south of the sheet. */
export function onWorldSheet(lat: number, lon: number): Sheet | null {
  if (!(Math.abs(lon) <= 180) || lat > 90 || lat < -60) return null;
  const [l, p] = [lon * RAD, lat * RAD];
  const p2 = p * p;
  const p4 = p2 * p2;
  return [
    487.5 + 180.3876800925639 * l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
    276.58269085138346 - 180.3876800925639 * p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))),
  ];
}
