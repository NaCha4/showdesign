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
  const { planScale, standing, stageOutline, footprint, lounge, loungeOutline, tables, service, audience, audienceApron, rows } = model;
  const surfaces = [];
  const landings = [];
  const stairs = [];
  function surface(poly, low, high = low, startZ, endZ) {
    const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z);
    surfaces.push({ poly, low, high, startZ, endZ, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  }
  function span(side, left, right, fromZ, toZ) {
    return [[left * side, fromZ], [right * side, fromZ], [right * side, toZ], [left * side, toZ]]
      .map(([x, z]) => [x * planScale, z * planScale]);
  }
  function landing(side, left, right, fromZ, toZ, height) {
    const poly = span(side, left, right, fromZ, toZ);
    landings.push({ poly, height });
    surface(poly, height);
  }
  function stairsBetween(side, left, right, startZ, endZ, low, high) {
    const poly = span(side, left, right, startZ, endZ);
    const start = startZ * planScale;
    const end = endZ * planScale;
    stairs.push({ poly, startZ: start, endZ: end, low, high, center: side * (left + right) / 2 * planScale, width: (right - left) * planScale });
    surface(poly, low, high, start, end);
  }

  surface(loungeOutline, lounge.level);
  for (const row of rows) for (const tread of row.treads) surface(tread.outline, tread.level);
  surface(audienceApron, rows.at(-1).height);
  for (const side of [-1, 1]) {
    stairsBetween(side, 14.66, 16.24, .12, 8.67, 0, audience.level);
    landing(side, 14.63, 18.38, 8.63, 10.03, audience.level);
    landing(side, 10.4, 14.68, 8.45, 9.95, audience.level);
    landing(side, 9.1, 10.75, 5.86, 9.3, audience.level);
    stairsBetween(side, 16.89, 18.44, 8.69, -1.16, audience.level, lounge.level);
    landing(side, 15.36, 18.44, -2.55, -1.12, lounge.level);
    landing(side, 15.36, 16.88, -1.19, 8.2, lounge.level);
  }

  function obstacles(x, z, height) {
    if (height < .36) return inside(x, z, stageOutline) ||
      edgeDistance(x, z, stageOutline) < radius ||
      edgeDistance(x, z, model.screens.main.baseOutline, false) < radius;
    if (Math.abs(height - lounge.level) > .38 || !inside(x, z, loungeOutline)) return false;
    return tables.some((table) => Math.hypot(x - table.x, z - table.y) < table.diameter / 2 + radius) ||
      inside(x, z, service) || edgeDistance(x, z, service) < radius;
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

  const midpoint = rows[Math.floor(rows.length / 2)];
  const stops = [
    { id: 'front', label: '1층 앞 스탠딩', x: 0, z: model.sightlines.front.viewer.y, y: 0, yaw: 0 },
    { id: 'rear', label: '1층 뒤 스탠딩', x: -6.9 * planScale, z: -16.4 * planScale, y: 0, yaw: Math.PI + .25 },
    { id: 'seats', label: '2층 공연석', x: 0, z: midpoint.y, y: midpoint.height, yaw: 0 },
    { id: 'lounge', label: '3층 파티 라운지', x: 0, z: lounge.railY(0) + 1.12, y: lounge.level, yaw: 0 },
    { id: 'stairs', label: '오른쪽 계단 입구', x: 15.45 * planScale, z: -.45 * planScale, y: 0, yaw: Math.PI },
  ];
  for (const point of stops) point.y = floorAt(point.x, point.z, point.y) ?? point.y;
  return { floorAt, step, landings, stairs, stops, standing };
}
