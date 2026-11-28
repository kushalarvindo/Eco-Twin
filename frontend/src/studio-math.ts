import campus from "./campus-geographic.json";
import * as SunCalc from "suncalc";

export type MapPoint = [number, number, number];
export type ProposalObject = {
  id: string;
  kind: "tree" | "bin" | "solar" | "tank";
  point: MapPoint;
  rotation: number;
};
export type Proposal = { id: string; name: string; objects: ProposalObject[] };
export function inside(point: number[], polygon: number[][]) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      hit = !hit;
  }
  return hit;
}
export function mapCoordinates(point: MapPoint) {
  const [lon, lat] = campus.origin_lon_lat;
  return {
    latitude: lat - (point[2] * 6) / 111320,
    longitude:
      lon + (point[0] * 6) / (111320 * Math.cos((lat * Math.PI) / 180)),
  };
}
export function sceneCoordinates(
  latitude: number,
  longitude: number,
): MapPoint {
  const [lon, lat] = campus.origin_lon_lat;
  return [
    ((longitude - lon) * 111320 * Math.cos((lat * Math.PI) / 180)) / 6,
    0,
    ((lat - latitude) * 111320) / 6,
  ];
}
function distanceToEdge(p: number[], a: number[], b: number[]) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = dx * dx + dz * dz;
  const t = len
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len))
    : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
export const WALK_EYE_OFFSET = 1.7 / 6;

const WALK_BLOCKED_TREES: [number, number][] = [
  [-43.1, 7.6],
  [-46.5, 4.45],
  [-31.66, 15.37],
  [-12.46, 3.64],
  [1.69, -17.49],
  [0.07, -7.34],
  [3.6, -5.14],
  [9.29, 21.89],
  [-28.7, -15.0],
  [-25.7, -11.9],
  [-31.7, -18.1],
  [-38.3, -11.4],
  [-39.9, -12.9],
  [-43.4, -6.2],
  [8.7, 21.1],
  [11.1, 22.5],
  [6.4, 19.7],
  [-17.2, 5.2],
];

function pointToSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
) {
  const dx = bx - ax,
    dz = bz - az,
    len = dx * dx + dz * dz;
  const t = len
    ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len))
    : 0;
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

export function surfaceHeightAt(x: number, z: number): number {
  for (const road of campus.roads) {
    const halfW = Math.max(0.24, (road.width_units || 0.45) * 0.65);
    for (let i = 1; i < road.points.length; i++) {
      if (
        pointToSegmentDist(
          x,
          z,
          road.points[i - 1][0],
          road.points[i - 1][1],
          road.points[i][0],
          road.points[i][1],
        ) <= halfW
      ) {
        return 0.1325;
      }
    }
  }
  const entrances = (
    campus as unknown as { entrances?: EntranceMeta[] }
  ).entrances;
  if (
    entrances?.some(
      (e) => Math.hypot(x - e.point[0], z - e.point[1]) <= 2.35,
    )
  ) {
    return 0.12;
  }
  const parkingAreas = (
    campus as unknown as { parking_areas?: { points: number[][] }[] }
  ).parking_areas;
  if (parkingAreas?.some((p) => inside([x, z], p.points))) return 0.095;
  if (campus.green.some((g) => inside([x, z], g.points))) return 0.08;
  return 0;
}

export function walkable(x: number, z: number) {
  const point = [x, z];
  if (!inside(point, campus.boundary)) return false;

  const hitsBuilding = campus.buildings.some((b) => {
    if (b.tags.building === "roof") return false;
    const holes = (b as { holes?: number[][][] }).holes ?? [];
    const inExterior = inside(point, b.points);
    const inHole = holes.some((h) => inside(point, h));
    if (inExterior && !inHole) return true;
    const nearOuter = b.points.some(
      (a, i) =>
        distanceToEdge(point, a, b.points[(i + 1) % b.points.length]) < 0.14,
    );
    const nearInner = holes.some((h) =>
      h.some(
        (a, i) => distanceToEdge(point, a, h[(i + 1) % h.length]) < 0.14,
      ),
    );
    return nearOuter || nearInner;
  });
  if (hitsBuilding) return false;

  const geoExtra = campus as unknown as {
    main_gate?: { point: [number, number]; width: number; angle: number } | null;
    landmarks?: { kind: string; point: [number, number] }[];
    entrances?: EntranceMeta[];
  };

  // Collide with Main Gate central security booth & twin canopy pillars
  if (geoExtra.main_gate) {
    const g = geoExtra.main_gate;
    if (Math.hypot(x - g.point[0], z - g.point[1]) < 0.34) return false;
    const cosA = Math.cos(g.angle),
      sinA = Math.sin(g.angle);
    for (const sign of [-1, 1]) {
      const lx = sign * g.width * 0.72;
      const px = g.point[0] + lx * cosA;
      const pz = g.point[1] - lx * sinA;
      if (Math.hypot(x - px, z - pz) < 0.2) return false;
    }
  }

  // Collide with mapped physical campus landmarks (Aircraft Model planter, Founder's Memorial, Temple)
  for (const lm of geoExtra.landmarks ?? []) {
    const r = lm.kind === "artwork" ? 0.85 : 0.48;
    if (Math.hypot(x - lm.point[0], z - lm.point[1]) < r) return false;
  }

  // Collide with protruding Library glazed rotunda & Admin portico piers
  const libMain = geoExtra.entrances?.find((e) => e.building_id === "library");
  if (libMain) {
    const rx = libMain.point[0] + Math.sin(libMain.angle) * 0.1;
    const rz = libMain.point[1] + Math.cos(libMain.angle) * 0.1;
    if (Math.hypot(x - rx, z - rz) < 0.68) return false;
  }

  // Collide with tree trunks anchored in lawns/setbacks
  for (const [tx, tz] of WALK_BLOCKED_TREES) {
    if (Math.hypot(x - tx, z - tz) < 0.22) return false;
  }

  return true;
}

export function resolveWalkMove(
  x: number,
  z: number,
  dx: number,
  dz: number,
): [number, number] {
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return [x, z];
  const steps = Math.max(1, Math.ceil(dist / 0.08));
  const sx = dx / steps,
    sz = dz / steps;
  let cx = x,
    cz = z;
  for (let i = 0; i < steps; i++) {
    if (walkable(cx + sx, cz + sz)) {
      cx += sx;
      cz += sz;
    } else {
      if (walkable(cx + sx, cz)) cx += sx;
      if (walkable(cx, cz + sz)) cz += sz;
    }
  }
  return [cx, cz];
}

export function headingLabel(yaw: number): string {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return `${dirs[Math.round(deg / 45) % 8]} · ${Math.round(deg)}°`;
}

export function nearestBuildingInfo(x: number, z: number): {
  id: string;
  name: string;
  distanceM: number;
} {
  let best = campus.buildings[0];
  let bestD = Infinity;
  for (const b of campus.buildings) {
    const d = Math.hypot(x - b.centroid[0], z - b.centroid[1]);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return {
    id: best.id,
    name: best.name,
    distanceM: Math.round(bestD * 6),
  };
}
type EntranceMeta = {
  id: string;
  kind: string;
  building_id: string;
  point: [number, number];
  angle: number;
};

function buildingEntrances(id: string): EntranceMeta[] {
  const list =
    (campus as unknown as { entrances?: EntranceMeta[] }).entrances ?? [];
  return list
    .filter((e) => e.building_id === id)
    .sort((a, b) => (a.kind === "main" ? -1 : b.kind === "main" ? 1 : 0));
}

function distToRing(x: number, z: number, pts: number[][]): number {
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const vx = b[0] - a[0],
      vz = b[1] - a[1],
      len2 = vx * vx + vz * vz || 1;
    const t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / len2),
    );
    minD = Math.min(
      minD,
      Math.hypot(x - (a[0] + t * vx), z - (a[1] + t * vz)),
    );
  }
  return minD;
}

export function walkStart(id: string): MapPoint {
  const greenTarget = campus.green.find((g) => g.id === id);
  const b = campus.buildings.find((b) => b.id === id);
  const targetCentroid = b?.centroid ?? greenTarget?.centroid ?? campus.buildings[0].centroid;
  const targetRing = b?.points ?? greenTarget?.points ?? campus.buildings[0].points;

  if (b) {
    for (const ent of buildingEntrances(b.id)) {
      const nx = Math.sin(ent.angle),
        nz = Math.cos(ent.angle);
      for (const dist of [1.95, 1.55, 1.25, 0.95]) {
        const cx = ent.point[0] + nx * dist,
          cz = ent.point[1] + nz * dist;
        if (walkable(cx, cz) && distToRing(cx, cz, b.points) >= 0.72) {
          return [cx, surfaceHeightAt(cx, cz) + WALK_EYE_OFFSET, cz];
        }
      }
    }
    // Fall back to facing the primary facade (longest edge) outward normal
    const edges = b.points
      .slice(1)
      .map((p, i) => ({
        a: b.points[i],
        b: p,
        length: Math.hypot(p[0] - b.points[i][0], p[1] - b.points[i][1]),
      }))
      .sort((x, y) => y.length - x.length);
    for (const edge of edges.slice(0, 3)) {
      const mx = (edge.a[0] + edge.b[0]) / 2,
        mz = (edge.a[1] + edge.b[1]) / 2;
      const dx = edge.b[0] - edge.a[0],
        dz = edge.b[1] - edge.a[1];
      const len = edge.length || 1;
      let nx = -dz / len,
        nz = dx / len;
      if (inside([mx + nx * 0.25, mz + nz * 0.25], b.points)) {
        nx = -nx;
        nz = -nz;
      }
      for (const dist of [2.15, 1.75, 1.35]) {
        const cx = mx + nx * dist,
          cz = mz + nz * dist;
        if (walkable(cx, cz) && distToRing(cx, cz, b.points) >= 0.72) {
          return [cx, surfaceHeightAt(cx, cz) + WALK_EYE_OFFSET, cz];
        }
      }
    }
  }
  const options = campus.roads
    .flatMap((r) => r.points)
    .filter(([x, z]) => walkable(x, z));
  const clear = options.filter(
    ([x, z]) => !b || distToRing(x, z, targetRing) >= 0.45,
  );
  const pool = clear.length ? clear : options;
  const p = [...pool].sort(
    (a, c) =>
      Math.hypot(a[0] - targetCentroid[0], a[1] - targetCentroid[1]) -
      Math.hypot(c[0] - targetCentroid[0], c[1] - targetCentroid[1]),
  )[0];
  return p
    ? [p[0], surfaceHeightAt(p[0], p[1]) + WALK_EYE_OFFSET, p[1]]
    : [0, WALK_EYE_OFFSET, 0];
}

export function walkYaw(id: string, fromPoint?: MapPoint): number {
  const b = campus.buildings.find((b) => b.id === id);
  const greenTarget = campus.green.find((g) => g.id === id);
  const fallback = b?.centroid ?? greenTarget?.centroid ?? campus.buildings[0].centroid;
  const from = fromPoint ?? walkStart(id);
  const ent = b ? buildingEntrances(b.id)[0] : undefined;
  const nearEnt =
    ent && Math.hypot(ent.point[0] - from[0], ent.point[1] - from[2]) < 2.8
      ? ent.point
      : null;
  const target = nearEnt ?? fallback;
  return Math.atan2(-(target[0] - from[0]), -(target[1] - from[2]));
}
export function polygonArea(points: MapPoint[]) {
  return (
    Math.abs(
      points.reduce((total, p, i) => {
        const q = points[(i + 1) % points.length];
        return total + p[0] * q[2] - q[0] * p[2];
      }, 0),
    ) * 18
  );
}
export function pathDistance(points: MapPoint[]) {
  return points.reduce(
    (total, p, i) =>
      i
        ? total +
          Math.hypot(
            p[0] - points[i - 1][0],
            p[1] - points[i - 1][1],
            p[2] - points[i - 1][2],
          ) *
            6
        : 0,
    0,
  );
}
export function sunPosition(date: string, hour: number) {
  const time = new Date(
    date +
      "T" +
      String(Math.floor(hour)).padStart(2, "0") +
      ":" +
      String(Math.round((hour % 1) * 60)).padStart(2, "0") +
      ":00+05:30",
  );
  if (!Number.isFinite(time.getTime()) || hour < 0 || hour > 23.75)
    throw new Error("Choose a valid date and time.");
  const sun = SunCalc.getPosition(
    time,
    campus.origin_lon_lat[1],
    campus.origin_lon_lat[0],
  );
  const az = (sun.azimuth * Math.PI) / 180,
    alt = (sun.altitude * Math.PI) / 180;
  return {
    ...sun,
    vector: [
      Math.sin(az) * Math.cos(alt) * 100,
      Math.sin(alt) * 100,
      -Math.cos(az) * Math.cos(alt) * 100,
    ] as [number, number, number],
  };
}
export function validProposal(value: unknown): value is Proposal {
  if (!value || typeof value !== "object") return false;
  const p = value as Proposal;
  return (
    typeof p.id === "string" &&
    p.id.length <= 80 &&
    typeof p.name === "string" &&
    p.name.length > 0 &&
    p.name.length <= 100 &&
    Array.isArray(p.objects) &&
    p.objects.length <= 40 &&
    new Set(p.objects.map((o) => o?.id)).size === p.objects.length &&
    p.objects.every(
      (o) =>
        o &&
        typeof o.id === "string" &&
        o.id.length <= 80 &&
        ["tree", "bin", "solar", "tank"].includes(o.kind) &&
        Array.isArray(o.point) &&
        o.point.length === 3 &&
        o.point.every(Number.isFinite) &&
        inside([o.point[0], o.point[2]], campus.boundary) &&
        o.point[1] >= 0 &&
        o.point[1] < 30 &&
        Number.isFinite(o.rotation) &&
        Math.abs(o.rotation) <= 360,
    )
  );
}
