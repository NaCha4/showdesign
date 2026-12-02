const radius = .28;

export function inside(x, z, polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[j];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) result = !result;
  }
  return result;
}

export function edgeDistance(x, z, polygon, closed = true) {
  let closest = Infinity;
  for (let i = closed ? 0 : 1; i < polygon.length; i++) {
    const [ax, az] = polygon[(i + polygon.length - 1) % polygon.length], [bx, bz] = polygon[i];
    const dx = bx - ax, dz = bz - az;
    const along = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    closest = Math.min(closest, Math.hypot(x - ax - along * dx, z - az - along * dz));
  }
  return closest;
}

export function createNavigation(model) {
  const { standing, stageOutline, footprint, lounge, loungeOutline, tables, railGuests, market,
    audience, audienceEntry, audienceApron, rows, sightlines } = model;
  const surfaces = [];
  const landings = [];
  const stairs = [];
  function surface(poly, low, high = low, startZ, endZ) {
    const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z);
    surfaces.push({ poly, low, high, startZ, endZ, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  }
  function span(side, left, right, fromZ, toZ) {
    return [[left * side, fromZ], [right * side, fromZ], [right * side, toZ], [left * side, toZ]];
  }
  function landing(side, left, right, fromZ, toZ, height) {
    const poly = span(side, left, right, fromZ, toZ);
    landings.push({ poly, height });
    surface(poly, height);
  }
  function stairsBetween(side, left, right, startZ, endZ, low, high) {
    const poly = span(side, left, right, startZ, endZ);
    stairs.push({ poly, startZ, endZ, low, high, center: side * (left + right) / 2, width: right - left });
    surface(poly, low, high, startZ, endZ);
  }

  surface(loungeOutline, lounge.level);
  for (const tread of audienceEntry) surface(tread.outline, tread.level);
  for (const row of rows) for (const tread of row.treads) surface(tread.outline, tread.level);
  surface(audienceApron, rows.at(-1).height);
  for (const side of [-1, 1]) {
    stairsBetween(side, 46.5, 49.5, 35, 2.8, 0, audience.entryLevel);
    landing(side, 16.9, 49.5, -1.2, 2.85, audience.entryLevel);
    stairsBetween(side, 42.5, 45.5, 2.8, 33.9, audience.entryLevel, 22.9);
    landing(side, 42.5, 49, 33.85, 36, 22.9);
    stairsBetween(side, 46, 49, 33.9, 15.8, 22.9, lounge.level);
    landing(side, 39, 49, 14.4, 19.2, lounge.level);
  }

  function obstacles(x, z, height) {
    if (height < .36) return inside(x, z, stageOutline) ||
      edgeDistance(x, z, stageOutline) < radius ||
      edgeDistance(x, z, model.screens.main.baseOutline, false) < radius;
    if (Math.abs(height - lounge.level) > .38 || !inside(x, z, loungeOutline)) return false;
    return tables.some((table) => Math.hypot(x - table.x, z - table.y) < table.diameter / 2 + radius ||
      table.stools.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < .27 + radius)) ||
      railGuests.some((guest) => Math.hypot(x - guest.x, z - guest.z) < .24 + radius) ||
      market.some(({outline}) => inside(x, z, outline) || edgeDistance(x, z, outline) < radius);
  }

  function floorAt(x, z, previous) {
    let best = null;
    if (previous < .34 && inside(x, z, footprint) && edgeDistance(x, z, footprint) >= radius) best = 0;
    for (const path of surfaces) {
      if (x < path.minX || x > path.maxX || z < path.minZ || z > path.maxZ ||
          previous + .36 < path.low || previous - .42 > path.high ||
          !inside(x, z, path.poly)) continue;
      const height = path.low === path.high ? path.low : path.low +
        Math.max(0, Math.min(1, (z - path.startZ) / (path.endZ - path.startZ))) * (path.high - path.low);
      if (height - previous > .36 || previous - height > .42 || height < (best ?? -1)) continue;
      best = height;
    }
    return best === null || obstacles(x, z, best) ? null : best;
  }

  function step(location, dx, dz) {
    const result = { ...location };
    for (const [x, z] of [[result.x + dx, result.z], [null, result.z + dz]]) {
      const candidateX = x ?? result.x;
      const height = floorAt(candidateX, z, result.y);
      if (height === null) continue;
      Object.assign(result, { x: candidateX, z, y: height });
    }
    return result;
  }

  function seatStop(row, label, id) {
    return { id, label, x: 0, z: row.y, y: row.height, yaw: 0, eye: audience.eye,
      pitch: Math.atan2(model.screens.main.target.height - row.eye, row.y - model.screens.main.target.y) };
  }
  function rearStop(id, label, { viewer, target }) {
    return {
      id, label, x: viewer.x, z: viewer.y, y: 0,
      yaw: Math.atan2(viewer.x - target.x, viewer.y - target.y),
      pitch: Math.atan2(target.height - viewer.height, Math.hypot(target.x - viewer.x, target.y - viewer.y)),
    };
  }
  const stops = [
    { id: 'front', label: '1층 앞 스탠딩 (A)', x: 0, z: sightlines.front.viewer.y, y: 0, yaw: 0, pitch: .10 },
    rearStop('rear', '무대 뒤 중앙 (B)', sightlines.rear),
    seatStop(rows[0], '2층 앞열 (C)', 'seats'),
    seatStop(rows.at(-1), '2층 뒷열 (D)', 'seats-back'),
    { id: 'lounge', label: '3층 파티 라운지 (E)', x: .6, z: 41.7, y: lounge.level, yaw: 0, pitch: -.065 },
  ];
  for (const point of stops) point.y = floorAt(point.x, point.z, point.y) ?? point.y;
  return { floorAt, step, landings, stairs, stops, standing };
}
