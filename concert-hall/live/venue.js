import * as T from '../../vendor/three/three.module.js';
import { speakerLayout } from './sound.js?v=arena-4302';

export const broadcastLayer = 3;

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintedTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function woodTexture() {
  const rng = random(392);
  const texture = paintedTexture(768, 512, (ctx, width, height) => {
    for (let row = 0; row < 16; row++) {
      const y = row * 32;
      const t = Math.floor(rng() * 21);
      ctx.fillStyle = `rgb(${65 + t},${39 + t},${25 + t})`;
      ctx.fillRect(0, y, width, 32);
      ctx.fillStyle = '#281d18';
      ctx.fillRect(0, y + 31, width, 1);
      ctx.fillRect((row * 177) % width, y, 2, 31);
      for (let grain = 0; grain < 50; grain++) {
        ctx.strokeStyle = grain % 2 ? '#fac88716' : '#13080122';
        const x = rng() * width, w = 35 + rng() * 410, startY = y + 2 + rng() * 27;
        ctx.beginPath();
        ctx.moveTo(x, startY);
        ctx.bezierCurveTo(x + w * .3, startY - 1.35, x + w * .73, startY + 1.3, x + w, startY);
        ctx.stroke();
      }
    }
  });
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(.34, .3);
  return texture;
}

function acousticTexture() {
  const rng = random(81);
  const texture = paintedTexture(768, 512, (ctx, width, height) => {
    ctx.fillStyle = '#171e24';
    ctx.fillRect(0, 0, width, height);
    for (let column = 0; column < 32; column++) {
      const x = column * 24;
      const grain = Math.floor(rng() * 17);
      const fade = ctx.createLinearGradient(x, 0, x + 20, 0);
      fade.addColorStop(0, '#2c2927');
      fade.addColorStop(.2, `rgb(${76 + grain},${62 + grain},${48 + grain})`);
      fade.addColorStop(.82, '#504537');
      fade.addColorStop(1, '#282323');
      ctx.fillStyle = fade;
      ctx.fillRect(x, 0, 19, height);
      for (let detail = 0; detail < 5; detail++) {
        ctx.fillStyle = '#f6d6a50c';
        ctx.fillRect(x + rng() * 18, 0, 1, height);
      }
    }
    for (const y of [119, 254, 389]) {
      ctx.fillStyle = '#0f161be3';
      ctx.fillRect(0, y, width, 4);
    }
  });
  texture.wrapS = T.RepeatWrapping;
  texture.repeat.x = 12;
  return texture;
}

export function curvedSurface(bands, material, flip = false) {
  const points = [], uv = [], index = [];
  const height = bands.length, width = bands[0].length;
  for (const [row, band] of bands.entries()) {
    for (const [column, [x, z, y]] of band.entries()) {
      const u = column / (width - 1);
      points.push(x, y, z);
      uv.push(flip ? 1 - u : u, row / (height - 1));
      if (row === height - 1 || column === width - 1) continue;
      const first = row * width + column, next = first + width;
      index.push(first, first + 1, next, first + 1, next + 1, next);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new T.Mesh(geometry, material);
}

export function boxBatch(parent, entries, material, geometry = new T.BoxGeometry(1, 1, 1)) {
  if (!entries.length) return null;
  const object = new T.InstancedMesh(geometry, material, entries.length);
  const transform = new T.Object3D();
  for (const [index, { x, y, z, w, h, d, yaw = 0, color }] of entries.entries()) {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(0, yaw, 0);
    transform.updateMatrix();
    object.setMatrixAt(index, transform.matrix);
    if (color) object.setColorAt(index, color);
  }
  parent.add(object);
  return object;
}

function plateGeometry(vertices, top, depth) {
  const shape = new T.Shape();
  vertices.forEach(([x, z], index) => index ? shape.lineTo(x, -z) : shape.moveTo(x, -z));
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, top - depth, 0);
}

function mergePlates(parent, plans, material) {
  if (!plans.length) return;
  const geometries = plans.map(({ poly, y, depth }) => plateGeometry(poly, y, depth));
  const components = geometries.reduce((sum, g) => sum + g.attributes.position.array.length, 0);
  const positions = new Float32Array(components);
  const normals = new Float32Array(components);
  const uvs = new Float32Array(components / 3 * 2);
  let offset = 0;
  for (const geometry of geometries) {
    positions.set(geometry.attributes.position.array, offset);
    normals.set(geometry.attributes.normal.array, offset);
    uvs.set(geometry.attributes.uv.array, offset / 3 * 2);
    offset += geometry.attributes.position.array.length;
    geometry.dispose();
  }
  const merged = new T.BufferGeometry();
  merged.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  const object = new T.Mesh(merged, material);
  parent.add(object);
  return object;
}

function sign(parent, text, x, y, z, width, yaw = 0, sub = '') {
  const texture = paintedTexture(768, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#19272c');
    grad.addColorStop(1, '#111a22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c29663';
    ctx.fillRect(0, 0, 10, h);
    ctx.font = '700 61px "Malgun Gothic", system-ui, sans-serif';
    ctx.fillStyle = '#f9e8cb';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 36, sub ? 72 : 96, w - 69);
    if (sub) {
      ctx.font = '30px ui-monospace, monospace';
      ctx.fillStyle = '#c4ad91';
      ctx.fillText(sub, 39, 134, w - 75);
    }
  });
  const panel = new T.Mesh(new T.PlaneGeometry(width, width / 4),
    new T.MeshBasicMaterial({ map: texture, toneMapped: false, side: T.DoubleSide }));
  panel.position.set(x, y, z);
  panel.rotation.y = yaw;
  parent.add(panel);
  return panel;
}

function idleArtwork() {
  return paintedTexture(1024, 476, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w * .6, h * .52, 0, w * .6, h * .52, 520);
    gradient.addColorStop(0, '#6b4930');
    gradient.addColorStop(.48, '#282128');
    gradient.addColorStop(1, '#090f17');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 15; i++) {
      ctx.strokeStyle = `rgba(250,191,125,${.07 + i * .011})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(w * .7, h * .66, 154 + i * 18, 49 + i * 9, -.27, Math.PI, 2.3 * Math.PI);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffdfb3';
    ctx.font = '700 115px Georgia, serif';
    ctx.fillText('CURVE', w * .5, h * .54);
    ctx.font = '600 26px monospace';
    ctx.fillStyle = '#ead0b0';
    ctx.fillText('C O N C E R T   H A L L', w * .5, h * .66);
  });
}

const screenBands = ({ outline, bottom, top }) =>
  [bottom, top].map((height) => outline.map(([x, z]) => [x, z, height]));

function performanceDisplay(idle, { width, height, rear = false, paletteShift = 0, contentHeight = .5 }) {
  const imageWidth = height * .86 * (16 / 9) / width;
  return new T.ShaderMaterial({
    uniforms: {
      feed: { value: idle }, live: { value: 0 }, time: { value: 0 },
      imageWidth: { value: imageWidth }, panels: { value: rear ? 3 : 1 }, paletteShift: { value: paletteShift },
      contentHeight: { value: contentHeight },
    },
    side: rear ? T.BackSide : T.DoubleSide,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D feed;
      uniform float live, time, imageWidth, panels, paletteShift, contentHeight;

      void main() {
        float zone = vUv.x < .3175 ? .135 : (vUv.x > .6825 ? .865 : .5);
        float panel = panels > 1.0 ? zone : .5;
        vec2 crop = vec2((vUv.x - panel) / imageWidth, (vUv.y - contentHeight) / .86);
        float frame = max(abs(crop.x), abs(crop.y));
        float wave = sin(time * .38 + vUv.x * 14.0 - vUv.y * 3.0);
        float ribbon = exp(-16.0 * abs(vUv.y - .52 - wave * .19));
        vec3 cool = vec3(.025, .11, .19);
        vec3 warm = vec3(.33, .11, .041);
        vec3 wash = mix(cool, warm, .48 + .45 * sin(vUv.x * 7.0 + time * .19 + paletteShift));
        vec3 color = wash * (.35 + ribbon * (.46 + live * .88));
        color += wash * (.12 + live * .13) * pow(.5 + .5 * sin(vUv.y * 39.0 + wave * 2.4), 7.0);
        float border = (1.0 - smoothstep(.505, .52, frame)) * smoothstep(.488, .501, frame);
        color += vec3(.52, .27, .13) * border;
        vec3 image = texture2D(feed, clamp(crop + .5, 0.0, 1.0)).rgb;
        color = mix(color, image, 1.0 - smoothstep(.484, .50, frame));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createVenue(scene, model, navigation) {
  const { planScale, hall, stage, stageEdges, stageWalls, stageOutline, standing, footprint, audience, audienceGuard,
    audienceEntry, audienceApron, rows, lounge, loungeOutline, railPoints, viewingStrip, partyRoute, partyCrossRoute, tables, service, screens } = model;
  scene.background = new T.Color('#111722');
  scene.fog = new T.FogExp2('#111824', .009 / planScale);
  const space = new T.Group();
  const stageSet = new T.Group();
  const ambient = new T.HemisphereLight('#e8e4dc', '#536378', 1.95);
  ambient.layers.enable(broadcastLayer);
  scene.add(space, stageSet, ambient);
  const wash = new T.DirectionalLight('#ffddbe', 2.7);
  wash.position.set(-9*planScale, 17.2, 4*planScale);
  const sideWash = new T.DirectionalLight('#a6d8ff', 1.7);
  sideWash.position.set(8*planScale, 13.9, -12*planScale);
  wash.layers.enable(broadcastLayer);
  sideWash.layers.enable(broadcastLayer);
  scene.add(wash, sideWash);

  const matte = (color, roughness = .77, metalness = .06) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const base = matte('#353b46');
  const slate = matte('#26303a');
  const black = matte('#18202a');
  const steel = matte('#495664', .37, .63);
  const copper = matte('#ab7d4b', .37, .48);
  const oak = new T.MeshStandardMaterial({ map: woodTexture(), roughness: .61, metalness: .08 });
  const carpet = matte('#293b43');
  const brass = new T.MeshBasicMaterial({ color: '#ffcb87', toneMapped: false });
  const edgeBlue = new T.MeshBasicMaterial({ color: '#99e5ea', toneMapped: false });
  const glass = new T.MeshPhysicalMaterial({ color: '#bbdfe6', opacity: .16, transparent: true, depthWrite: false, roughness: .34, side: T.DoubleSide });
  const shell = new T.MeshStandardMaterial({ map: acousticTexture(), roughness: .83, side: T.DoubleSide });
  const perimeter = [...footprint, footprint[0]];
  space.add(curvedSurface([0, hall.height].map((y) => perimeter.map(([x, z]) => [x, z, y])), shell));
  mergePlates(space, [{ poly: footprint, y: 0, depth: .36 }], base);
  mergePlates(space, [{ poly: footprint.map(([x, z]) => [x * .995, z]), y: hall.height, depth: .17 }], black);
  mergePlates(space, Object.values(standing).map((poly) => ({ poly, y: .013, depth: .012 })), carpet);
  mergePlates(stageSet, [{ poly: stageOutline, y: stage.height, depth: stage.height }], oak);
  mergePlates(space, [{ poly: loungeOutline, y: lounge.level, depth: lounge.slab }], oak);
  mergePlates(space, [{ poly: viewingStrip, y: lounge.level + .02, depth: .02 }], slate);
  mergePlates(space, rows.flatMap((row) => row.blocks.map((poly) => ({ poly, y: row.height, depth: row.slab }))), carpet);
  mergePlates(space, [
    ...rows.flatMap((row) => row.treads.map((tread) => ({ poly: tread.outline, y: tread.level, depth: .43 }))),
    ...audienceEntry.map(({ outline: poly, level: y }) => ({ poly, y, depth: audience.slab })),
    { poly: audienceApron, y: rows.at(-1).height, depth: audience.slab },
    ...navigation.landings.map(({ poly, height }) => ({ poly, y: height, depth: .22 })),
  ], slate);

  const trim = new Map();
  function add(crate, material) {
    if (!trim.has(material)) trim.set(material, []);
    trim.get(material).push(crate);
  }
  function outline(points, y, height, width, material) {
    for (const [[ax, az], [bx, bz]] of points.slice(0, -1).map((a, i) => [a, points[i + 1]])) {
      add({ x: (ax + bx) / 2, y, z: (az + bz) / 2, w: Math.hypot(bx - ax, bz - az) + .014, h: height, d: width,
        yaw: -Math.atan2(bz - az, bx - ax) }, material);
    }
  }
  function guard(points, y, height) {
    const bands = [y + .08, y + height - .07].map((level) => points.map(([x, z]) => [x, z, level]));
    space.add(curvedSurface(bands, glass));
    outline(points, y + height, .057, .091, copper);
    for (const [index, [x, z]] of points.entries()) {
      if (index % 4 && index !== points.length - 1) continue;
      add({x, y: y + height / 2, z, w: .047, h: height, d: .047}, steel);
    }
  }
  outline(perimeter, hall.height - .52, .095, .115, brass);
  outline(perimeter, .22, .032, .095, brass);
  outline(perimeter, hall.height - 2.7, .12, .23, black);
  for (const z of [-13, -6, 1, 8, 15, 21].map((depth)=>depth*planScale)) {
    const extent = model.widthAt(z) - .4;
    add({ x: 0, y: hall.height - .37, z, w: extent * 2, h: .37, d: .39 }, black);
    add({ x: 0, y: hall.height - .58, z, w: extent * 1.78, h: .025, d: .055 }, new T.MeshBasicMaterial({ color: '#9aadbd', toneMapped: false }));
  }
  for (const [i, [x, z]] of footprint.entries()) {
    if (i % 3) continue;
    add({ x: x * .995, y: hall.height * .5, z, w: .21, h: hall.height, d: .27, yaw: Math.atan2(x, z - 2*planScale) }, black);
  }
  for (const edge of Object.values(stageEdges)) {
    outline(edge, stage.height - .09, .20, .16, black);
    outline(edge, stage.height - .015, .034, .082, brass);
  }
  for (const wall of stageWalls) outline(wall, stage.height * .54, stage.height * 1.08, .17, black);
  guard(audienceGuard, audience.entryLevel, audience.rail);
  guard(railPoints, lounge.level, lounge.rail);
  outline([...partyRoute, partyRoute[0]], lounge.level + .025, .009, .034, brass);
  outline(partyCrossRoute, lounge.level + .026, .009, .027, brass);

  for (const flight of navigation.stairs) {
    const steps = Math.ceil((flight.high - flight.low) / .179);
    const run = (flight.endZ - flight.startZ) / steps;
    const rise = (flight.high - flight.low) / steps;
    const lane = Math.abs(run);
    for (let i = 0; i < steps; i++) {
      const y = flight.low + rise * (i + 1);
      const z = flight.startZ + run * (i + .5);
      add({ x: flight.center, y: y - .20, z, w: flight.width, h: .40, d: lane + .025 }, slate);
      add({ x: flight.center, y: y + .012, z: z - run * .43, w: flight.width - .055, h: .024, d: .035 }, brass);
      if (i % 4 === 0 || i === steps - 1) for (const side of [-1, 1]) {
        add({ x: flight.center + side * (flight.width / 2 - .028), y: y + .53, z, w: .045, h: 1.06, d: .045 }, steel);
      }
    }
    for (const side of [-1, 1]) {
      const x = flight.center + side * (flight.width / 2 - .03);
      const bar = new T.Mesh(new T.CylinderGeometry(.031, .031, Math.hypot(flight.endZ - flight.startZ, flight.high - flight.low), 10), copper);
      bar.position.set(x, (flight.low + flight.high) / 2 + 1.06, (flight.endZ + flight.startZ) / 2);
      const slope = new T.Vector3(0, flight.high - flight.low, flight.endZ - flight.startZ).normalize();
      bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), slope);
      space.add(bar);
    }
  }
  const relay = screens.relay;
  outline(relay.outline, relay.top + .10, .20, .22, black);
  outline(relay.outline, relay.top + .21, .058, .19, edgeBlue);
  outline(relay.outline, relay.bottom - .10, .22, .18, black);
  for (const index of [0, 8, 56, 64]) {
    const [x, z] = relay.outline[index];
    add({ x, y: (relay.top + .4) / 2, z: z + .30, w: .29, h: relay.top + .4, d: .34 }, steel);
  }

  const seatCloth = matte('#ffffff', .9);
  const seatColors = ['#77353b','#68313b','#884042','#682e34'].map((color) => new T.Color(color));
  const seatTops = [], seatBacks = [], armrests = [], seatStems = [];
  const curvedChair = new T.BoxGeometry(1, 1, 1);
  for (const [i, seat] of rows.flatMap((row) => row.seats).entries()) {
    const { x, y: z, height, angle: yaw } = seat;
    const color = seatColors[i % 4];
    const f = (along, across, y, w, h, d) => ({
      x: x + along * Math.sin(yaw) + across * Math.cos(yaw), z: z + along * Math.cos(yaw) - across * Math.sin(yaw),
      y: height + y, w, h, d, yaw, color,
    });
    seatTops.push(f(.01, 0, .38, .53, .195, .54));
    seatBacks.push(f(.205, 0, .67, .54, .60, .16));
    armrests.push({...f(.045, -.257, .55, .068, .064, .36), color: null},
      {...f(.045, .257, .55, .068, .064, .36), color: null});
    seatStems.push({...f(.09, 0, .205, .23, .37, .25), color: null});
  }
  boxBatch(space, seatTops, seatCloth, curvedChair);
  boxBatch(space, seatBacks, seatCloth, curvedChair);
  boxBatch(space, armrests.concat(seatStems), black);

  const round = new T.CylinderGeometry(.5, .5, 1, 42);
  const stem = [], tops = [], goldRims = [], glasses = [], drinks = [];
  for (const table of tables) {
    const { x, y: z, diameter } = table;
    const y = lounge.level + lounge.tableHeight;
    stem.push({ x, y: y - .55, z, w: .18, h: 1.0, d: .18 }, { x, y: lounge.level + .03, z, w: .65, h: .06, d: .65 });
    tops.push({ x, y, z, w: diameter, h: .093, d: diameter });
    goldRims.push({ x, y: y - .041, z, w: diameter + .014, h: .018, d: diameter + .014 });
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3 + x;
      const gx = x + Math.sin(angle) * diameter * .29, gz = z + Math.cos(angle) * diameter * .29;
      glasses.push({x:gx,y:y+.137,z:gz,w:.098,h:.18,d:.098});
      drinks.push({x:gx,y:y+.108,z:gz,w:.075,h:.105,d:.075});
    }
    goldRims.push({ x, y: y + .072, z, w: .22, h: .053, d: .22 });
    drinks.push({ x, y: y + .13, z, w: .10, h: .14, d: .10 });
  }
  boxBatch(space, stem, steel, round);
  boxBatch(space, tops, matte('#7a4a35', .56), round);
  boxBatch(space, goldRims, copper, round);
  boxBatch(space, glasses, glass, round);
  boxBatch(space, drinks, new T.MeshStandardMaterial({ color: '#e2a160', emissive: '#2b1810', roughness: .37 }), round);
  mergePlates(space, [{ poly: service, y: lounge.level + 1.08, depth: 1.08 }], oak);
  const barDepth = (service[0][1]+service[2][1])/2;
  add({ x: 0, y: lounge.level + 1.12, z: barDepth, w: 6.4*planScale, h: .08, d: 1.12*planScale }, copper);
  for (let i = 0; i < 19; i++) {
    const x = (i - 9) * .39;
    add({x,y:lounge.level+1.28,z:barDepth+.23,w:.11,h:.28,d:.11}, i % 2 ? brass : steel);
  }
  for (const signSide of [-1, 1]) {
    sign(space, '층간 계단', signSide * 48, 2.43, 34.7, 2.6, 0, 'STAIRS  1F · 2F · 3F');
    sign(space, '파티 라운지', signSide * 45.1, lounge.level + 2.04, 17, 2.6, Math.PI, '3F    LOUNGE');
  }
  sign(space, '라운지 바', 0, lounge.level + 2.5, barDepth+.24, 3.8, Math.PI, 'FOOD  ·  DRINKS');
  sign(space, '뒤 스탠딩', -13*planScale, 2.85, -13*planScale, 2.25, -.44, '1F    REAR STANDING');

  // Flown PA, deck monitors and a lit truss frame keep the center stage clear.
  const scenic = new Map();
  const stageAdd = (crate, material) => {
    if (!scenic.has(material)) scenic.set(material, []);
    scenic.get(material).push(crate);
  };
  const speakerDrivers = [];
  for (const speaker of speakerLayout(model)) {
    const { role, x, y, z, aim } = speaker;
    const yaw = Math.atan2(aim[0], aim[2]);
    const count = role === 'main' ? 6 : role === 'rear' ? 3 : 1;
    const width = role === 'sub' ? 1.20 : role === 'main' ? .90 : .63;
    const height = role === 'sub' ? .72 : role === 'main' ? .41 : .36;
    const depth = role === 'sub' ? .80 : .52;
    for (let i=0;i<count;i++) {
      const by = y + (i - (count - 1)/2)*(height+.038);
      add({x,y:by,z,w:width,h:height,d:depth,yaw},black);
      add({x:x+Math.sin(yaw)*(depth/2+.01),y:by,z:z+Math.cos(yaw)*(depth/2+.01),w:width*.91,h:height*.86,d:.03,yaw},steel);
      for (const side of [-1,1]) speakerDrivers.push({
        x:x+Math.sin(yaw)*(depth/2+.034)+side*Math.cos(yaw)*width*.21,
        y:by,
        z:z+Math.cos(yaw)*(depth/2+.034)-side*Math.sin(yaw)*width*.21,
        w:width*.30,h:height*.72,d:.032,yaw,
      });
    }
  }
  boxBatch(space,speakerDrivers,black,new T.CylinderGeometry(.5,.5,1,18).rotateX(Math.PI/2));
  for (const x of [-4.8, -2.2, .2, 2.55, 4.8]) {
    stageAdd({x:x*planScale,y:stage.height+.23,z:-5.83*planScale,w:.76,h:.39,d:.54}, black);
    stageAdd({x:x*planScale,y:stage.height+.23,z:-5.83*planScale+.29,w:.53,h:.22,d:.054}, steel);
  }
  for (const z of [-5.92, -10.3].map((depth)=>depth*planScale)) {
    stageAdd({ x:0,y:16.55,z,w:22.6*planScale,h:.16,d:.24 }, steel);
    stageAdd({ x:0,y:16.17,z,w:22.6*planScale,h:.16,d:.16 }, steel);
    const trussLength=22.2*planScale;
    for (let x=-trussLength/2; x<=trussLength/2; x+=.96) {
      stageAdd({x,y:16.36,z,w:.086,h:.49,d:.21}, steel);
    }
  }
  for (const [material, entries] of scenic) boxBatch(stageSet, entries, material);
  stageSet.traverse((object) => object.layers.enable(broadcastLayer));
  for (const [material, entries] of trim) boxBatch(space, entries, material);

  const idle = idleArtwork();
  const domeWidth = screens.main.outline.at(-1)[0] * 2;
  const mainMaterial = performanceDisplay(idle, {
    width: domeWidth, height: screens.high.bottom - screens.main.bands[0][0][2],
  });
  const highMaterial = performanceDisplay(idle, {
    width: domeWidth, height: screens.high.top - screens.high.bottom, paletteShift: 2.4,
  });
  const relayMaterial = performanceDisplay(idle, {
    width: relay.outline.at(-1)[0] * 2, height: relay.top - relay.bottom, rear: true, paletteShift: .8,
    contentHeight: relay.contentHeight,
  });
  const displays = [mainMaterial, highMaterial, relayMaterial];
  const mainScreen = curvedSurface(screens.main.bands, mainMaterial);
  const highScreen = curvedSurface(screenBands(screens.high), highMaterial);
  const relayScreen = curvedSurface(screenBands(relay), relayMaterial, true);
  mainScreen.name = 'Dome broadcast';
  highScreen.name = 'Third-floor broadcast';
  relayScreen.name = 'Panoramic rear broadcast';
  space.add(mainScreen, highScreen, relayScreen);
  const stageBackdrop = paintedTexture(1024, 384, (ctx, width, height) => {
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#0a101d');
    background.addColorStop(.56, '#132742');
    background.addColorStop(1, '#532f2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    for (let band = 0; band < 12; band++) {
      ctx.strokeStyle = band % 3 ? '#74c3e725' : '#ebae6866';
      ctx.lineWidth = band % 3 ? 2 : 4;
      ctx.beginPath();
      ctx.moveTo(0, height * (.31 + band * .072));
      ctx.bezierCurveTo(width * .29, height * (.76 + band * .012),
        width * .67, height * (.4 + band * .015), width, height * (.2 + band * .052));
      ctx.stroke();
    }
  });
  const backdrop = new T.Mesh(new T.PlaneGeometry(125, 29),
    new T.MeshBasicMaterial({ map: stageBackdrop, toneMapped: false, fog: false }));
  backdrop.position.set(0, 12, stage.back - 3.5);
  backdrop.layers.set(broadcastLayer);
  scene.add(backdrop);

  const lightHousings = matte('#212630', .45, .4);
  const beams = [];
  const beamColors = ['#eab379','#60a9da','#f2a0c7','#70dadc','#fac988','#676af4'];
  const beamGeometry = new T.ConeGeometry(2.7, 14.8, 18, 1, true);
  beamGeometry.translate(0, -7.4, 0);
  for (const [i, color] of beamColors.entries()) {
    const mount = new T.Group();
    const x = (i - 2.5) * 2.7 * planScale;
    mount.position.set(x, 16.02, (i % 2 ? -10.1 : -6.13)*planScale);
    const housing = new T.Mesh(new T.CylinderGeometry(.215, .28, .41, 14), lightHousings);
    mount.add(housing);
    const lamp = new T.Mesh(new T.CircleGeometry(.20, 20), new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide }));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.y = -.219;
    mount.add(lamp);
    const beamMaterial = new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(color) }, strength: { value: .12 } },
      vertexShader: 'varying float depthAlong; void main(){depthAlong=-position.y/14.8; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 tint; uniform float strength; varying float depthAlong; void main(){gl_FragColor=vec4(tint,strength*pow(max(0.0,1.0-depthAlong),1.9));}',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
    mount.add(new T.Mesh(beamGeometry, beamMaterial));
    mount.rotation.z = -.29 + i * .116;
    space.add(mount);
    beams.push({ mount, beamMaterial });
  }
  return {
    setFeed(active, mainFeed) {
      for (const display of displays) {
        display.uniforms.feed.value = active ? mainFeed : idle;
        display.uniforms.live.value = Number(active);
      }
    },
    animate(time, playing) {
      for (const display of displays) display.uniforms.time.value = playing ? time : 0;
      for (const [i, {mount, beamMaterial}] of beams.entries()) {
        mount.rotation.z = -.29 + i * .116 + (playing ? Math.sin(time * .8 + i * 1.84) * .19 : 0);
        mount.rotation.x = .16 + (playing ? Math.sin(time * .69 - i * .61) * .23 : 0);
        beamMaterial.uniforms.strength.value = playing ? .20 + Math.sin(time * 5.3 + i) * .057 : .063;
      }
    },
  };
}
