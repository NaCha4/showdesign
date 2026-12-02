const concertModel = (() => {
  // x is the hall width, y runs from the rear standing area toward the terraces.
  // Heights and distances are expressed in meters.
  const planScale = 2.5;
  const enlarge = (points) => points.map(([x, y]) => [x * planScale, y * planScale]);
  const hall = { width: 112, front: -64, back: 77, height: 46 };
  const crown = [[47, 44, 44.2, 1.2], [38, 32, 41.3, 1.55], [26, 20.5, 39.7, 1.38]]
    .map(([radiusX, radiusZ, height, depth]) => [height - depth, height].map((level, layer) =>
      Array.from({ length: 97 }, (_, index) => {
        const angle = index * Math.PI / 48;
        const inset = layer ? 0 : .65;
        return [Math.cos(angle) * (radiusX - inset),
          7 + Math.sin(angle) * (radiusZ - inset), level + 1.4 * Math.cos(angle * 2)];
      })));
  const focus = { y: -5.72 * planScale, height: 2.7 };
  const audience = {
    first: 26.5, step: 1.18, count: 26, angle: 52 * Math.PI / 180, level: 13.2, eye: 1.2,
    clearance: .12, rail: 1.04, railSetback: .14, slab: .58, aisleSteps: 5, apron: 3.2, entryDepth: 3.35, entryLevel: 11.55,
  };
  const lounge = {
    level: 34, slab: .55, rail: 1.08, viewingDepth: 3.7, partyAisle: 3.2, crossAisle: 2.6,
    tableHeight: 1.05, tableClearance: .45,
  };
  const standingEye = 1.6;
  const colors = {
    stage: '#6de3d5',
    standing: '#88e0b1',
    audience: '#8ec9ff',
    lounge: '#f4c98e',
    screens: '#d9aaff',
  };
  const center = (hall.front + hall.back) / 2;
  const halfWidth = hall.width / 2;
  const halfDepth = (hall.back - hall.front) / 2;

  function widthAt(y) {
    return halfWidth * Math.sqrt(Math.max(0, 1 - ((y - center) / halfDepth) ** 2));
  }

  function rectangle(x, y, width, depth) {
    return [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];
  }

  const footprint = Array.from({ length: 72 }, (_, index) => {
    const angle = index * 2 * Math.PI / 72;
    return [Math.cos(angle) * halfWidth, center + Math.sin(angle) * halfDepth];
  });
  // Use the same sampled wall in the floor outline and the stage ends.
  const sortedWall = (side) => footprint.filter(([x]) => x * side >= 0).sort((a, b) => a[1] - b[1]);
  const leftWall = sortedWall(-1);
  const rightWall = sortedWall(1);
  function interpolate(points, axis, at) {
    const next = points.findIndex((point) => point[axis] >= at);
    const from = points[next - 1], to = points[next];
    const fraction = (at - from[axis]) / (to[axis] - from[axis]);
    return from[1 - axis] + fraction * (to[1 - axis] - from[1 - axis]);
  }
  const wallPoint = (wall, y) => [interpolate(wall, 1, y), y];
  function stageCurve(leftY, controlA, controlB, rightY) {
    const left = wallPoint(leftWall, leftY * planScale);
    const right = wallPoint(rightWall, rightY * planScale);
    const [innerLeft, innerRight] = enlarge([controlA, controlB]);
    return Array.from({ length: 37 }, (_, index) => {
      const t = index / 36;
      const a = 1 - t;
      return left.map((value, axis) => a ** 3 * value + 3 * a ** 2 * t * innerLeft[axis]
        + 3 * a * t ** 2 * innerRight[axis] + t ** 3 * right[axis]);
    });
  }
  const stageEdges = {
    rear: stageCurve(-13.45, [-7.4, -10.95], [5.8, -10.36], -10.05),
    front: stageCurve(-4.82, [-6.7, -5.13], [5.7, -6.12], -2.68),
  };
  const stage = {
    height: 1.65, bandHalfWidth: 6.4 * planScale,
    back: interpolate(stageEdges.rear, 0, 0),
    front: interpolate(stageEdges.front, 0, 0),
  };
  const wallBetween = (wall, from, to) => [from, ...wall.filter(([, y]) => y > from[1] && y < to[1]), to];
  const stageWalls = [
    wallBetween(leftWall, stageEdges.rear[0], stageEdges.front[0]),
    wallBetween(rightWall, stageEdges.rear.at(-1), stageEdges.front.at(-1)),
  ];
  const stageOutline = [
    ...stageEdges.rear,
    ...stageWalls[1].slice(1, -1),
    ...stageEdges.front.slice().reverse(),
    ...stageWalls[0].slice(1, -1).reverse(),
  ];
  const standingBuffer = { rear: 1.35, front: 1.48 };
  const standingWidth = { rear: 10.6 * planScale, front: 15.3 * planScale };
  function standingEdge(edge, width, offset) {
    return Array.from({ length: 25 }, (_, index) => {
      const x = width * (index / 12 - 1);
      return [x, interpolate(edge, 0, x) + offset];
    });
  }
  const standingSection = {
    rear: [-17.7 * planScale, stage.back - standingBuffer.rear],
    front: [stage.front + standingBuffer.front, 10.4 * planScale],
  };
  const standing = {
    rear: [[-standingWidth.rear, standingSection.rear[0]], [standingWidth.rear, standingSection.rear[0]],
      ...standingEdge(stageEdges.rear, standingWidth.rear, -standingBuffer.rear).reverse()],
    front: [...standingEdge(stageEdges.front, standingWidth.front, standingBuffer.front),
      [standingWidth.front, standingSection.front[1]], [-standingWidth.front, standingSection.front[1]]],
  };
  function standingGrid(width, start, end) {
    const spacing = 1.18;
    const points = [];
    const columns = Math.floor((width - .72) / spacing);
    for(let column=-columns;column<=columns;column++){
      const x=column*spacing;
      if(Math.abs(x)<2 || Math.abs(Math.abs(x) - width * .56)<1.5) continue;
      for(let y=start(x)+(Math.abs(column)%2)*.42; y<=end(x); y+=spacing) points.push([x,y]);
    }
    return points;
  }
  const standingSlots = {
    front: standingGrid(standingWidth.front, (x)=>interpolate(stageEdges.front,0,x)+standingBuffer.front+.7, ()=>standingSection.front[1]-.72),
    rear: standingGrid(standingWidth.rear, ()=>standingSection.rear[0]+.72, (x)=>interpolate(stageEdges.rear,0,x)-standingBuffer.rear-.7),
  };

  const radial = (radius, angle) => [radius * Math.sin(angle), focus.y + radius * Math.cos(angle)];
  const angles = Array.from({ length: 57 }, (_, index) => audience.angle * (index / 28 - 1));
  const arc = (radius) => angles.map((angle) => radial(radius, angle));
  const arcBand = (inner, outer) => [...arc(inner), ...arc(outer).reverse()];
  const firstEdge = audience.first - audience.step / 2;
  const lastEdge = audience.first + (audience.count - .5) * audience.step;
  const crossAisles = [-39, -26, -13, 0, 13, 26, 39].map((angle) =>
    ({ angle: angle * Math.PI / 180, width: angle ? 1.75 : 2.25 }));
  const sideWalks = [angleAtSide(-1), angleAtSide(1)];
  function angleAtSide(side) {
    return { angle: side * audience.angle, width: 2.40 };
  }
  function aisleOutline({ angle, width }) {
    const offset = (radius) => Math.atan2(width / 2, radius);
    return [
      radial(firstEdge, angle - offset(firstEdge)), radial(firstEdge, angle + offset(firstEdge)),
      radial(lastEdge + audience.apron, angle + offset(lastEdge + audience.apron)),
      radial(lastEdge + audience.apron, angle - offset(lastEdge + audience.apron)),
    ];
  }
  const audienceAisles = [...crossAisles, ...sideWalks].map(aisleOutline);
  const aisleEdges = (radius, aisle) => {
    const offset = Math.atan2(aisle.width / 2, radius);
    return [aisle.angle - offset, aisle.angle + offset];
  };
  const seatingBounds = [sideWalks[0], ...crossAisles, sideWalks[1]];
  function intervalBand(inner, outer, edges) {
    const vertices = (radius) => {
      const [from, to] = edges(radius);
      return Array.from({ length: 9 }, (_, index) => radial(radius, from + (to - from) * index / 8));
    };
    return [...vertices(inner), ...vertices(outer).reverse()];
  }
  const rows = [];
  for (let index = 0; index < audience.count; index++) {
    const radius = audience.first + audience.step * index;
    const previous = rows.at(-1);
    // Similar triangles: the ray from this eye clears the preceding eye by clearance.
    const eye = previous
      ? focus.height + (previous.eye + audience.clearance - focus.height) * radius / previous.radius
      : audience.level + audience.eye;
    const y = focus.y + radius;
    const height = eye - audience.eye;
    const inner = radius - audience.step / 2;
    const outer = radius + audience.step / 2;
    const seats = [];
    const seatPitch = .66;
    const limit = radius * audience.angle - sideWalks[0].width / 2 - .27;
    for (let length = -Math.floor(limit / seatPitch) * seatPitch + (index % 2) * seatPitch / 2; length <= limit; length += seatPitch) {
      const angle = length / radius;
      if (crossAisles.some((aisle) => Math.abs(Math.sin(angle - aisle.angle) * radius) < aisle.width / 2 + .27)) continue;
      const [x, depth] = radial(radius, angle);
      seats.push({ x, y: depth, height, angle });
    }
    const blocks = seatingBounds.slice(1).map((right, number) => intervalBand(inner, outer, (r) =>
      [aisleEdges(r, seatingBounds[number])[1], aisleEdges(r, right)[0]]));
    const treadDepth = (outer - inner) / audience.aisleSteps;
    const lowerHeight = previous?.height ?? height;
    const treads = seatingBounds.flatMap((aisle) =>
      Array.from({ length: audience.aisleSteps }, (_, step) => ({
        level: lowerHeight + (height - lowerHeight) * (step + 1) / audience.aisleSteps,
        outline: intervalBand(inner + step * treadDepth, inner + (step + 1) * treadDepth, (r) => aisleEdges(r, aisle)),
      })));
    const slab = Math.max(audience.slab, height - lowerHeight + .05);
    rows.push({ seats, y, eye, height, radius, inner, outer, blocks, treads, slab });
  }
  const audienceFront = arc(firstEdge);
  const entryEdge = firstEdge - audience.entryDepth;
  const entryTreadStart = entryEdge + .55;
  const entryStepCount = 9;
  const audienceEntry = [
    { outline: arcBand(entryEdge, entryTreadStart), level: audience.entryLevel },
    ...seatingBounds.slice(1).map((right, index) => ({
      outline: intervalBand(entryTreadStart, firstEdge, (r) => [aisleEdges(r, seatingBounds[index])[1], aisleEdges(r, right)[0]]),
      level: audience.entryLevel,
    })),
    ...seatingBounds.flatMap((aisle) => Array.from({ length: entryStepCount }, (_, step) => {
      const stepDepth = (firstEdge - entryTreadStart) / entryStepCount;
      return {
        outline: intervalBand(entryTreadStart + step * stepDepth, entryTreadStart + (step + 1) * stepDepth, (r) => aisleEdges(r, aisle)),
        level: audience.entryLevel + (audience.level - audience.entryLevel) * (step + 1) / entryStepCount,
      };
    })),
  ];
  const audienceGuard = arc(entryEdge + audience.railSetback);
  const audienceApron = arcBand(lastEdge, lastEdge + audience.apron);

  lounge.railY = (x) => (9.5 - .0125 * (x / planScale) ** 2) * planScale;
  const railWidth = 16.95 * planScale;
  const railPoints = Array.from({ length: 41 }, (_, index) => {
    const x = railWidth * (index / 20 - 1);
    return [x, lounge.railY(x)];
  });
  const halfLoungeBack = enlarge([
    [17.25, 13.42], [16, 16.4], [14.2, 19.3], [11.35, 22.3], [8.15, 24.5],
    [3.1, 25.85],
  ]).map(([x, y]) => [Math.min(x, widthAt(y) - .17), y]);
  const loungeBack = [...halfLoungeBack, ...halfLoungeBack.slice().reverse().map(([x, y]) => [-x, y])];
  const loungeOutline = [...railPoints, ...loungeBack];
  const viewingEdge = railPoints.map(([x, y]) => [x, y + lounge.viewingDepth]);
  const viewingStrip = [...railPoints, ...viewingEdge.slice().reverse()];
  const halfRoute = enlarge([[0, 12.73], [4.8, 12.59], [9.15, 12.08], [12.9, 11.4], [15.1, 11.2], [15.4, 13.43],
    [14.75, 16], [13.28, 18.15], [10.55, 20.65], [6.65, 22.13], [3.05, 22.51], [0, 22.51]]);
  const partyRoute = [...halfRoute, ...halfRoute.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const halfCrossRoute = enlarge([[0, 17.46], [3.7, 17.42], [7.35, 17.12], [10.4, 16.68], [12.7, 16.36], [14.75, 16]]);
  const partyCrossRoute = [...halfCrossRoute.slice(1).reverse().map(([x, y]) => [-x, y]), ...halfCrossRoute];
  const sideTables = [
    ...[4.7, 9.8, 14.9, 20, 25.1, 30.2].map((x) => ({ x, y: 35.5 - .004 * x ** 2, diameter: 1.83 })),
    ...[6.6, 12.0, 17.4, 22.8, 28.2].map((x) => ({ x, y: 40 - .004 * x ** 2, diameter: 1.84 })),
    { x: 4.8, y: 49.8, diameter: 2.16 }, { x: 11, y: 49.2, diameter: 2.05 }, { x: 17.2, y: 48.5, diameter: 1.97 },
  ];
  const tables = [...sideTables, ...sideTables.map((table) => ({ ...table, x: -table.x }))].map((table) => ({ ...table,
    stools: [-1, 1].map((side) => [table.x + side * (table.diameter / 2 + .39), table.y + .17]),
  }));
  const railGuests = [2.9, 6, 9.5, 13.2, 17.2, 21.6, 26.1, 31.5, 35.5].flatMap((distance, index) =>
    [-1, 1].map((side) => {
      const x = distance * side;
      return { x, z: lounge.railY(x) + .62 + ((index + (side + 1) / 2) % 3) * .12 };
    }));
  const market = [
    { id: 'pizza', name: '화덕 피자', sign: 'FORNO', x: -17.9, y: 59.15, width: 7.2, depth: 2.35, color: '#e39158',
      menu: ['마르게리타', '페퍼로니', '버섯 트러플'] },
    { id: 'bar', name: '칵테일 바', sign: 'CURVE BAR', x: -3, y: 61.35, width: 13.6, depth: 2.7, color: '#eec686',
      menu: ['하이볼', '생맥주', '유자 진토닉', '무알코올 자몽 피즈'] },
    { id: 'dessert', name: '디저트·커피', sign: 'AFTERGLOW', x: 8.25, y: 61, width: 6.2, depth: 2.4, color: '#dca0aa',
      menu: ['솔티드 캐러멜 젤라토', '베리 타르트', '콜드브루'] },
    { id: 'grill', name: '그릴·스낵', sign: 'CHAR & BUN', x: 17.9, y: 59.15, width: 7.2, depth: 2.35, color: '#8ac7b4',
      menu: ['스매시 버거', '간장 치킨', '감자튀김'] },
  ].map((shop) => {
    const front = shop.y - shop.depth / 2;
    const [left, right] = [shop.x - shop.width * .46, shop.x + shop.width * .46];
    // The side counters flare their queue toward the wall, clear of the curved aisle.
    const queueDepth = (x) => Math.abs(shop.x) < 15 ? 1.85
      : .64 + 1.13 * (Math.abs(x) - Math.min(Math.abs(left), Math.abs(right))) / (right - left);
    return { ...shop, front,
      outline: rectangle(shop.x - shop.width / 2, front, shop.width, shop.depth),
      queue: [[left, front - queueDepth(left)], [right, front - queueDepth(right)], [right, front - .09], [left, front - .09]],
      pickup: { x: shop.x - shop.width * .25, z: front - .72 },
    };
  });

  const dome = {
    baseY: -21.05 * planScale, seamY: -11.55 * planScale, bottom: .3,
    top: 23, width: 25.6 * planScale, wingBend: 5.2 * planScale,
  };
  function domePoint(across, rise) {
    // A quarter ellipse in section with a lateral bow that tapers to the flat seam.
    const remainingDepth = Math.sin((1 - rise) * Math.PI / 2);
    const heightProgress = Math.sin(rise * Math.PI / 2);
    const edgeBaseY = dome.baseY + dome.wingBend * across ** 2;
    const y = dome.seamY - (dome.seamY - edgeBaseY) * remainingDepth;
    const height = dome.top * heightProgress + dome.bottom * (1 - heightProgress);
    return [dome.width / 2 * across, y, height];
  }
  const domeBands = Array.from({ length: 29 }, (_, row) =>
    Array.from({ length: 37 }, (_, column) => domePoint(column / 18 - 1, row / 28)));
  const planEdge = (band) => band.map(([x, y]) => [x, y]);
  const baseOutline = planEdge(domeBands[0]);
  const seamOutline = planEdge(domeBands.at(-1));
  const [, domeTargetY, domeTargetHeight] = domePoint(0, .32);
  const relayCenterY = focus.y + entryEdge - .18;
  const relayOutline = Array.from({ length: 65 }, (_, index) => {
    const across = index / 32 - 1;
    return [44 * across, relayCenterY - 17.5 * across ** 2];
  });
  const relayBottom = 3.65;
  const relayTop = audience.level - audience.slab - .36;
  const relayLength = relayOutline.slice(1).reduce((sum, [x, y], i) =>
    sum + Math.hypot(x - relayOutline[i][0], y - relayOutline[i][1]), 0);
  const relayContentHeight = .555;
  const screens = {
    main: {
      label: '메인 돔 스크린',
      outline: seamOutline,
      bands: domeBands,
      section: domeBands.map((band) => band[18].slice(1)),
      baseOutline,
      seamOutline,
      projection: [...baseOutline, ...seamOutline.slice().reverse()],
      target: { y: domeTargetY, height: domeTargetHeight },
    },
    high: {
      label: '3층 상부 스크린',
      y: dome.seamY, bottom: dome.top, top: 42,
      outline: [seamOutline[0], seamOutline.at(-1)],
    },
    relay: {
      label: '무대 뒤 스탠딩용 곡면 중계',
      y: relayCenterY, bottom: relayBottom, top: relayTop,
      outline: relayOutline,
      length: relayLength,
      contentHeight: relayContentHeight,
      target: { x: 0, y: relayCenterY, height: relayBottom + (relayTop - relayBottom) * relayContentHeight },
    },
  };

  const degrees = (angle) => angle * 180 / Math.PI;
  const viewAt = (name, viewer, screen, contentZone = 0) => {
    const zoneX = screen.outline[0][0] * -contentZone;
    const target = contentZone ? {
      x: zoneX, y: interpolate(screen.outline, 0, zoneX), height: screen.target.height,
    } : screen.target ?? { x: 0, y: screen.y, height: (screen.bottom + screen.top) / 2 };
    const distance = Math.hypot((target.x ?? 0) - (viewer.x ?? 0), target.y - viewer.y);
    const angle = degrees(Math.atan2(target.height - viewer.height, distance));
    const [left, right] = [screen.outline[0], screen.outline.at(-1)];
    const ray = ([x, y]) => [x - (viewer.x ?? 0), y - viewer.y];
    const [ax, ay] = ray(left), [bx, by] = ray(right);
    const span = degrees(Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by));
    return { name, viewer, target, angle, span };
  };
  const rearContentZone = (x) => Math.abs(x) >= 14 ? Math.sign(x) * .73 : 0;
  const rearViewAt = (x, y) => viewAt('1층 뒤 → 중계', { x, y, height: standingEye }, screens.relay, rearContentZone(x));
  const rearLook = { x: 0, y: -15.8 * planScale };
  const sightlines = {
    front: viewAt('1층 앞 → 메인', { y: 5.2 * planScale, height: standingEye }, screens.main),
    rear: rearViewAt(rearLook.x, rearLook.y),
    rearSide: { ...rearViewAt(-8.3 * planScale, rearLook.y), name: '1층 뒤 측면 → 중계' },
    seats: viewAt('2층 → 메인', { y: rows.at(-1).y, height: rows.at(-1).eye }, screens.main),
    lounge: viewAt('3층 → 상부', { y: lounge.railY(0) + .55, height: lounge.level + standingEye }, screens.high),
  };
  const coverageSets = {
    front: standingSlots.front.map(([x, y]) => viewAt('', { x, y, height: standingEye }, screens.main)),
    rear: standingSlots.rear.map(([x, y]) => rearViewAt(x, y)),
    seats: rows.flatMap((row) => row.seats.map(({ x, y }) => viewAt('', { x, y, height: row.eye }, screens.main))),
    lounge: railPoints.map(([x, y]) => viewAt('', { x, y: y + 1, height: lounge.level + standingEye }, screens.high)),
  };
  const coverage = Object.fromEntries(Object.entries(coverageSets).map(([zone, views]) => [zone, {
    span: [Math.min(...views.map(({ span }) => span)), Math.max(...views.map(({ span }) => span))],
    tilt: [Math.min(...views.map(({ angle }) => angle)), Math.max(...views.map(({ angle }) => angle))],
  }]));
  const clearance = Math.min(...rows.slice(1).map((row, index) => {
    const previous = rows[index];
    return focus.height + (row.eye - focus.height) * previous.radius / row.radius - previous.eye;
  }));
  const seatCount = rows.reduce((sum, row) => sum + row.seats.length, 0);
  const standingCount = standingSlots.front.length + standingSlots.rear.length;
  const loungeCount = tables.length * 3;
  const capacity = { seats: seatCount, standing: standingCount, lounge: loungeCount, total: seatCount + standingCount + loungeCount };
  const maxAisleRise = Math.max((audience.level - audience.entryLevel) / entryStepCount,
    ...rows.slice(1).map((row, index) => (row.height - rows[index].height) / audience.aisleSteps));

  return {
    planScale, hall, crown, stage, focus, audience, lounge, colors, footprint, widthAt, rectangle, stageOutline, stageEdges, stageWalls,
    standing, standingSlots, standingSection, rows, audienceFront, audienceGuard, audienceEntry, audienceApron, audienceAisles, loungeOutline,
    railPoints, viewingStrip, viewingEdge, partyRoute, partyCrossRoute, tables, railGuests, market, screens,
    sightlines, coverage, rearViewAt, clearance, seatCount, capacity, maxAisleRise,
  };
})();
