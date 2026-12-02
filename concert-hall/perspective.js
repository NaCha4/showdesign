function createConcertPerspective(host) {
  const {
    planScale, hall, stage, audience, lounge, colors, footprint, rectangle, stageOutline, stageWalls, standing, rows, audienceGuard,
    audienceEntry, audienceApron, loungeOutline, railPoints, viewingStrip, partyRoute, partyCrossRoute, tables, market, screens,
  } = concertModel;
  const T = ConcertThree;
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setClearColor('#071727');
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8));
  renderer.domElement.setAttribute('aria-label', '회전 가능한 콘서트홀 3D 모형');
  host.appendChild(renderer.domElement);

  const room = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 360);
  const target = new T.Vector3(0, 12, (hall.front + hall.back) / 2);
  const structural = new T.MeshStandardMaterial({ color: '#324a60', roughness: .78 });
  const aisle = new T.MeshStandardMaterial({ color: '#517595', roughness: .8 });
  const rail = new T.MeshStandardMaterial({ color: '#9bb9ca', roughness: .58 });
  const edge = new T.LineBasicMaterial({ color: '#81acc8', transparent: true, opacity: .35 });
  const viewerLane = new T.MeshStandardMaterial({ color: '#956b48', roughness: .78 });
  const glass = new T.MeshStandardMaterial({ color: '#9dcced', transparent: true, opacity: .13, roughness: .48, depthWrite: false });
  const materials = Object.fromEntries(Object.entries(colors).map(([layer, color]) => [
    layer, [
      new T.MeshStandardMaterial({ color, roughness: .74 }),
      new T.MeshStandardMaterial({ color: new T.Color(color).multiplyScalar(.36), roughness: .72 }),
    ],
  ]));
  const lighting = new T.DirectionalLight('#e5f4ff', 1.65);
  lighting.position.set(14, 27, -12);
  room.add(lighting, new T.HemisphereLight('#d1ebff', '#414b68', 1.48));
  const slabBatches = new Map();
  const stripBatches = new Map();

  function slab(vertices, level, thickness, material, withEdge = false) {
    const shape = new T.Shape();
    shape.moveTo(vertices[0][0], -vertices[0][1]);
    for (const [x, y] of vertices.slice(1)) shape.lineTo(x, -y);
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    if (!withEdge) {
      geometry.rotateX(-Math.PI / 2).translate(0, level - thickness, 0);
      if (!slabBatches.has(material)) slabBatches.set(material, []);
      slabBatches.get(material).push(geometry);
      return;
    }
    const part = new T.Mesh(geometry, material);
    part.rotation.x = -Math.PI / 2;
    part.position.y = level - thickness;
    part.add(new T.LineSegments(new T.EdgesGeometry(geometry), edge));
    room.add(part);
  }

  function strip(points, base, top, thickness, material) {
    if (!stripBatches.has(material)) stripBatches.set(material, []);
    const segments = stripBatches.get(material);
    for (const [index, [x, y]] of points.slice(0, -1).entries()) {
      const [nextX, nextY] = points[index + 1];
      const length = Math.hypot(nextX - x, nextY - y);
      segments.push({
        size: [length + .012, top - base, thickness],
        angle: -Math.atan2(nextY - y, nextX - x),
        center: [(x + nextX) / 2, (base + top) / 2, (y + nextY) / 2],
      });
    }
  }

  function addSurfaceBatches() {
    for (const [material, parts] of slabBatches) {
      const components = parts.reduce((count, part) => count + part.attributes.position.array.length, 0);
      const positions = new Float32Array(components);
      const normals = new Float32Array(components);
      let offset = 0;
      for (const part of parts) {
        positions.set(part.attributes.position.array, offset);
        normals.set(part.attributes.normal.array, offset);
        offset += part.attributes.position.array.length;
        part.dispose();
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      room.add(new T.Mesh(geometry, material));
    }
    slabBatches.clear();

    const box = new T.BoxGeometry(1, 1, 1);
    const transform = new T.Object3D();
    for (const [material, segments] of stripBatches) {
      const pieces = new T.InstancedMesh(box, material, segments.length);
      for (const [index, segment] of segments.entries()) {
        transform.scale.set(...segment.size);
        transform.position.set(...segment.center);
        transform.rotation.y = segment.angle;
        transform.updateMatrix();
        pieces.setMatrixAt(index, transform.matrix);
      }
      room.add(pieces);
    }
    stripBatches.clear();
  }
  function guard(points, level, height) {
    strip(points, level + .08, level + height - .055, .035, glass);
    strip(points, level + height - .055, level + height, .075, rail);
  }
  function screenSurface(name, bands, material) {
    const columns = bands[0].length;
    const positions = bands.flatMap((band) => band.flatMap(([x, y, height]) => [x, height, y]));
    const indices = [];
    for (let row = 0; row < bands.length - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        const lower = row * columns + column;
        const upper = lower + columns;
        indices.push(lower, lower + 1, upper, lower + 1, upper + 1, upper);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const surface = new T.Mesh(geometry, material);
    surface.name = name;
    room.add(surface);
  }
  function disk(x, y, radius) {
    return Array.from({ length: 30 }, (_, index) => {
      const angle = index * 2 * Math.PI / 30;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    });
  }

  slab(footprint, 0, .53, structural, true);
  slab(stageOutline, stage.height, stage.height, materials.stage[0], true);
  for (const wall of stageWalls) strip(wall, 0, stage.height + .8, .14, structural);
  slab(rectangle(-3.65*planScale, -9.72*planScale, 2.1, 1.35), stage.height + .19, .19, materials.stage[1]);
  for (const area of Object.values(standing)) slab(area, .028, .028, materials.standing[1]);

  for (const row of rows) {
    for (const block of row.blocks) slab(block, row.height, row.slab, materials.audience[0]);
    for (const tread of row.treads) slab(tread.outline, tread.level, .39, aisle);
  }
  for (const tread of audienceEntry) slab(tread.outline, tread.level, audience.slab, aisle);
  slab(audienceApron, rows.at(-1).height, audience.slab, aisle, true);
  guard(audienceGuard, audience.entryLevel, audience.rail);

  const seats = rows.flatMap((row) => row.seats);
  const cushions = new T.InstancedMesh(new T.BoxGeometry(.45, .15, .39), materials.audience[1], seats.length);
  const backs = new T.InstancedMesh(new T.BoxGeometry(.45, .55, .10), materials.audience[1], seats.length);
  cushions.name = 'Seat cushions';
  backs.name = 'Seat backs';
  const transform = new T.Object3D();
  for (const [index, seat] of seats.entries()) {
    transform.rotation.y = seat.angle;
    transform.position.set(seat.x, seat.height + .34, seat.y);
    transform.updateMatrix();
    cushions.setMatrixAt(index, transform.matrix);
    transform.position.set(seat.x + .17 * Math.sin(seat.angle), seat.height + .55, seat.y + .17 * Math.cos(seat.angle));
    transform.updateMatrix();
    backs.setMatrixAt(index, transform.matrix);
  }
  room.add(cushions, backs);

  slab(loungeOutline, lounge.level, lounge.slab, materials.lounge[1], true);
  slab(viewingStrip, lounge.level + .018, .018, viewerLane);
  guard(railPoints, lounge.level, lounge.rail);
  strip([...partyRoute, partyRoute[0]], lounge.level + .012, lounge.level + .026, .082, materials.lounge[0]);
  strip(partyCrossRoute, lounge.level + .012, lounge.level + .026, .082, materials.lounge[0]);
  for (const { x, y, diameter } of tables) {
    slab(disk(x, y, diameter / 2), lounge.level + lounge.tableHeight, .1, materials.lounge[0], true);
    slab(disk(x, y, .23), lounge.level + lounge.tableHeight - .1, lounge.tableHeight - .1, materials.lounge[1]);
  }
  for (const shop of market) {
    slab(shop.outline, lounge.level + 1.10, 1.1, materials.lounge[1], true);
    slab(shop.queue, lounge.level + .022, .022, viewerLane);
  }
  for (const x of [-9.2, 9.2]) slab(rectangle(x*planScale - .26, 22.5*planScale, .52, .52), lounge.level - lounge.slab, lounge.level - lounge.slab, structural);

  materials.screens[0].emissive.set(colors.screens);
  materials.screens[0].emissiveIntensity = .19;
  const curvedScreenMaterial = materials.screens[0].clone();
  curvedScreenMaterial.side = T.DoubleSide;
  materials.screens.push(curvedScreenMaterial);
  screenSurface('Main dome screen', screens.main.bands, curvedScreenMaterial);
  strip(screens.high.outline, screens.high.bottom, screens.high.top, .21, materials.screens[0]);
  const relay = screens.relay;
  const relayBands = [relay.bottom, relay.top].map((height) => relay.outline.map(([x, y]) => [x, y, height]));
  screenSurface('Rear relay screen', relayBands, curvedScreenMaterial);
  const crownFinish = new T.MeshStandardMaterial({
    color: '#8c7355', emissive: '#45351f', emissiveIntensity: .62,
    metalness: .25, roughness: .55, side: T.DoubleSide,
  });
  for (const [index, bands] of concertModel.crown.entries()) {
    screenSurface(`Suspended lighting ring ${index + 1}`, bands, crownFinish);
  }
  addSurfaceBatches();
  const grid = new T.GridHelper(100*planScale, 25, '#36516a', '#1b344c');
  grid.position.set(0, -.55, target.z);
  room.add(grid);

  let lastWidth = 0;
  let lastHeight = 0;
  let previousLayer;
  return {
    render(view, selected) {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const aspect = width / height;
      const frame = Math.max(27, 31 / aspect) * planScale / view.zoom;
      camera.left = -frame * aspect;
      camera.right = frame * aspect;
      camera.top = frame;
      camera.bottom = -frame;
      camera.updateProjectionMatrix();
      const distance = 82 * planScale;
      const radius = distance * Math.cos(view.pitch);
      camera.position.set(target.x + radius * Math.sin(view.yaw), target.y + distance * Math.sin(view.pitch), target.z + radius * Math.cos(view.yaw));
      camera.lookAt(target);
      if (selected !== previousLayer) {
        for (const [layer, parts] of Object.entries(materials)) {
          for (const material of parts) {
            material.emissive.set(layer === selected || layer === 'screens' ? colors[layer] : '#000000');
            material.emissiveIntensity = layer === selected ? .44 : .19;
          }
        }
        previousLayer = selected;
      }
      if (width !== lastWidth || height !== lastHeight) {
        renderer.setSize(width, height, false);
        lastWidth = width;
        lastHeight = height;
      }
      renderer.render(room, camera);
    },
  };
}
