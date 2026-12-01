import * as THREE from './vendor/three/three.module.js';

export const stops = [
  { name: '중앙 전망대', x: 0, z: 4, yaw: -.22, pitch: .02, color: '#a4f5e3' },
  { name: '프리즘 연구실', x: -5.6, z: -2.7, yaw: .8, pitch: .02, color: '#9ce9fb' },
  { name: '안테나 데크', x: 5.5, z: -6.4, yaw: -.63, pitch: .12, color: '#ffd59f' },
];

export const walkBounds = { minX: -7.3, maxX: 7.3, minZ: -9.9, maxZ: 6.3 };

const noiseShader = `
  float hash(vec3 p) {
    p = fract(p * .3183099 + vec3(.2, .6, .7)) * 19.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(
      mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
          mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
          mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

const localPositionVertex = `
  varying vec3 localPosition;
  void main() {
    localPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function randomGenerator(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function addSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(205, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: localPositionVertex,
    fragmentShader: `
      varying vec3 localPosition;
      ${noiseShader}
      void main() {
        vec3 p = normalize(localPosition);
        float cloud = noise(p*8.0)*.55 + noise(p*16.0)*.28 + noise(p*37.0)*.12 + noise(p*91.0)*.05;
        float band = exp(-pow((p.y + .34*p.x - .16)/.18, 2.0));
        float arc = max(0.0, dot(p, normalize(vec3(.55,.08,-.82))));
        vec3 base = vec3(.003,.008,.018);
        base += pow(arc, 9.0)*vec3(.007,.032,.044);
        base += pow(cloud,2.3)*band*vec3(.039,.137,.161);
        base += pow(max(0.0,dot(p,normalize(vec3(-.20,.20,-1.0)))),35.0)*vec3(.093,.052,.032);
        gl_FragColor = vec4(base, 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.renderOrder = -3;
  scene.add(sky);

  const random = randomGenerator(208);
  for (const [count, size, opacity] of [[2200, .18, .62], [300, .31, .75], [36, .53, .9]]) {
    const points = [], colors = [];
    for (let i = 0; i < count; i++) {
      const elevation = Math.asin(random() * 2 - 1);
      const angle = random() * Math.PI * 2;
      const width = Math.cos(elevation) * 190;
      points.push(width * Math.cos(angle), 190 * Math.sin(elevation), width * Math.sin(angle));
      const value = .43 + .57 * random();
      colors.push(value, value * (.79 + random() * .21), value * (.78 + random() * .22));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const stars = new THREE.Points(geometry, new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    stars.renderOrder = -2;
    scene.add(stars);
  }

  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = sunCanvas.height = 128;
  const context = sunCanvas.getContext('2d');
  const glow = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, '#fffef5');
  glow.addColorStop(.032, '#fff1d4');
  glow.addColorStop(.09, '#ffc58cad');
  glow.addColorStop(.25, '#eba67630');
  glow.addColorStop(1, '#eaa17400');
  context.fillStyle = glow;
  context.fillRect(0, 0, 128, 128);
  const sunTexture = new THREE.CanvasTexture(sunCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTexture, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  sun.position.set(-21, 26, -144);
  sun.scale.setScalar(29);
  sun.renderOrder = -1;
  scene.add(sun);
}

function addPlanet(scene) {
  const orbit = new THREE.Group();
  orbit.position.set(34, 20, -118);
  orbit.rotation.set(.31, .1, -.34);
  scene.add(orbit);

  const planet = new THREE.Mesh(new THREE.SphereGeometry(24, 76, 46), new THREE.ShaderMaterial({
    uniforms: { spin: { value: 0 } },
    vertexShader: `
      varying vec3 spherePoint;
      varying vec3 viewNormal;
      varying vec3 toCamera;
      void main() {
        spherePoint = normalize(position);
        viewNormal = normalize(normalMatrix * normal);
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        toCamera = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      uniform float spin;
      varying vec3 spherePoint;
      varying vec3 viewNormal;
      varying vec3 toCamera;
      ${noiseShader}
      void main() {
        vec3 p = normalize(spherePoint);
        float lon = atan(p.z, p.x) + spin;
        vec3 samplePoint = vec3(cos(lon), p.y*3.3, sin(lon));
        float weave = noise(samplePoint * 4.0)*.6 + noise(samplePoint*13.0)*.3 + noise(samplePoint*39.0)*.1;
        float latitude = p.y + .038 * (weave-.5);
        float band = .52 + sin(latitude*51.0 + sin(latitude*12.0)*.7)*.23;
        band += sin(latitude*124.0 + weave*3.5)*.13 + sin(latitude*260.0)*.055;
        vec3 warm = mix(vec3(.34,.14,.078), vec3(.86,.58,.30), band);
        vec3 clouds = mix(warm, vec3(.96,.79,.54), smoothstep(.52,.86,weave)*.72);
        clouds = mix(clouds, vec3(.29,.47,.50), smoothstep(.23,.71,-p.y)*.56);
        float sun = smoothstep(-.21,.90,dot(p,normalize(vec3(-.87,.56,.42))));
        float rim = pow(1.0 - max(0.0,dot(normalize(viewNormal),normalize(toCamera))), 4.0);
        vec3 color = clouds * (.07 + sun*.96) + rim * mix(vec3(.011,.035,.047), vec3(.29,.17,.072), sun);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  orbit.add(planet);

  const ringGeometry = new THREE.RingGeometry(31, 53, 120, 16);
  ringGeometry.rotateX(-Math.PI / 2);
  const rings = new THREE.Mesh(ringGeometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: localPositionVertex,
    fragmentShader: `
      varying vec3 localPosition;
      void main() {
        float radius = length(localPosition.xz);
        float t = (radius - 31.0) / 22.0;
        float bands = .57 + .20*sin(radius*2.3) + .14*sin(radius*7.5) + .07*sin(radius*22.0);
        float gap = 1.0 - .94*exp(-pow((t-.61)/.032,2.0)) - .58*exp(-pow((t-.83)/.018,2.0));
        float edges = smoothstep(0.0,.12,t) * (1.0-smoothstep(.86,1.0,t));
        vec3 toSun = normalize(vec3(-.87,.56,.42));
        float alignment = dot(toSun,localPosition);
        float penumbra = smoothstep(21.8,25.8,length(localPosition - toSun*alignment));
        float sunlight = alignment < 0.0 ? .23 + .77*penumbra : 1.0;
        vec3 ringColor = mix(vec3(.59,.66,.60),vec3(.92,.60,.34),.45+.36*sin(radius*.58));
        gl_FragColor = vec4(ringColor*sunlight, bands*gap*edges*.88);
        #include <colorspace_fragment>
      }
    `,
  }));
  orbit.add(rings);
  return planet.material.uniforms.spin;
}

function mesh(parent, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function box(parent, material, width, height, depth, x, y, z) {
  return mesh(parent, new THREE.BoxGeometry(width, height, depth), material, x, y, z);
}

function beam(parent, material, start, end, width, depth = width) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const bar = box(parent, material, width, direction.length(), depth, 0, 0, 0);
  bar.position.copy(from).lerp(to, .5);
  bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return bar;
}

function createStation(scene) {
  const station = new THREE.Group();
  scene.add(station);
  const frame = new THREE.MeshStandardMaterial({ color: 0x263745, roughness: .47, metalness: .41 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x526776, roughness: .42, metalness: .26 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x101923, roughness: .75 });
  const teal = new THREE.MeshBasicMaterial({ color: 0x8fffe6 });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffd398 });
  const dimTeal = new THREE.MeshBasicMaterial({ color: 0x28515b });

  const ambient = new THREE.HemisphereLight(0xa8d2df, 0x282945, 2.1);
  const sun = new THREE.DirectionalLight(0xffca9e, 2.35);
  sun.position.set(-12, 18, -15);
  const fill = new THREE.DirectionalLight(0x80eaf8, .85);
  fill.position.set(4, 3, 12);
  scene.add(ambient, sun, fill);

  box(station, dark, 16.3, .46, 18.9, 0, -.3, -2.1);
  const tiles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.97, .12, 2.04),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .46, metalness: .27 }),
    72,
  );
  const transform = new THREE.Matrix4();
  const random = randomGenerator(51);
  for (let i = 0; i < tiles.count; i++) {
    const col = i % 8, row = Math.floor(i / 8);
    const x = (col - 3.5) * 2.02;
    transform.makeTranslation(x, -.064, 6.2 - row * 2.08);
    tiles.setMatrixAt(i, transform);
    tiles.setColorAt(i, new THREE.Color(0x273746).multiplyScalar(.81 + random() * .46));
  }
  station.add(tiles);

  for (const side of [-1, 1]) {
    const x = 7.85 * side;
    box(station, trim, .18, .22, 18.65, x, .1, -2.09);
    box(station, dimTeal, .055, .022, 17.45, 6.95 * side, .018, -2.06);
    box(station, dimTeal, .045, .02, 18, 1.23 * side, .014, -2.2);
    box(station, frame, .095, .12, 18.5, x, 1.02, -2.05);
    box(station, trim, .075, .075, 18.5, x, .43, -2.05);
    for (const z of [-11, -7.7, -4.2, -.8, 2.65, 6.65]) {
      box(station, frame, .19, 1.02, .21, x, .49, z);
      box(station, teal, .025, .048, .48, x - .12 * side, 1.04, z + .34);
      box(station, teal, .048, .025, .46, 1.23 * side, .023, z);
    }
    for (const z of [-9.65, -3.6, 4.65]) {
      beam(station, frame, [x, 0, z], [x, 4.7, z], .34, .46);
      beam(station, frame, [x, 4.7, z], [6.45 * side, 6.12, z], .34, .46);
      beam(station, trim, [x - .15 * side, 1.18, z + .23], [x - .15 * side, 4.54, z + .23], .045, .048);
      beam(station, teal, [x - .18 * side, 2.25, z + .25], [x - .18 * side, 4.55, z + .25], .032);
    }
    box(station, frame, .32, .31, 16, 6.43 * side, 6.12, -2.45);
  }

  for (const z of [-9.65, -3.6, 4.65]) {
    box(station, frame, 13, .34, .46, 0, 6.12, z);
    box(station, teal, 2.55, .026, .04, -4.95, 5.94, z);
    box(station, teal, 2.55, .026, .04, 4.95, 5.94, z);
  }
  for (const z of [-11.28, 7.08]) {
    box(station, frame, 16, .15, .22, 0, 1.03, z);
    box(station, trim, 16, .08, .11, 0, .44, z);
    for (const x of [-7.7, -5.1, -2.55, 0, 2.55, 5.1, 7.7]) {
      box(station, frame, .18, 1.04, .21, x, .49, z);
      box(station, amber, .3, .035, .04, x, 1.116, z);
    }
  }

  const prismX = -7.15, prismZ = -3.95;
  const pedestal = new THREE.CylinderGeometry(.46, .6, .77, 8);
  mesh(station, pedestal, frame, prismX, .38, prismZ);
  mesh(station, new THREE.CylinderGeometry(.44, .44, .04, 16), teal, prismX, .78, prismZ);
  const crystal = mesh(station, new THREE.OctahedronGeometry(.65), new THREE.MeshStandardMaterial({
    color: 0x72dfdc, emissive: 0x177f86, emissiveIntensity: .7, roughness: .24, metalness: .4, flatShading: true,
  }), prismX, 1.58, prismZ);
  crystal.scale.set(.76, 1.38, .76);
  crystal.rotation.z = .2;
  const crystalEdges = new THREE.LineSegments(new THREE.EdgesGeometry(crystal.geometry), new THREE.LineBasicMaterial({ color: 0xbafdec }));
  crystal.add(crystalEdges);

  const mast = new THREE.Group();
  mast.position.set(7.14, 0, -7.95);
  station.add(mast);
  mesh(mast, new THREE.CylinderGeometry(.23, .4, .67, 8), frame, 0, .34, 0);
  mesh(mast, new THREE.CylinderGeometry(.11, .2, 1.62, 10), trim, 0, 1.27, 0);
  const dish = new THREE.Group();
  mast.add(dish);
  dish.position.y = 2.12;
  dish.rotation.set(.85, 0, -.34);
  const profile = [];
  for (let step = 0; step <= 10; step++) {
    const radius = step / 10;
    profile.push(new THREE.Vector2(radius * .86, radius * radius * .41));
  }
  const reflector = new THREE.MeshStandardMaterial({ color: 0x72828d, metalness: .36, roughness: .47, side: THREE.DoubleSide });
  mesh(dish, new THREE.LatheGeometry(profile, 32), reflector, 0, 0, 0);
  const rim = mesh(dish, new THREE.TorusGeometry(.86, .023, 6, 32), amber, 0, .41, 0);
  rim.rotation.x = Math.PI / 2;
  for (const angle of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    beam(dish, trim, [.82 * Math.sin(angle), .40, .82 * Math.cos(angle)], [0, .6, 0], .038);
  }
  mesh(dish, new THREE.SphereGeometry(.09, 10, 8), amber, 0, .61, 0);

  return crystal;
}

function makeLabel(label, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 150;
  const paint = canvas.getContext('2d');
  paint.fillStyle = '#08131ee8';
  paint.fillRect(3, 3, 506, 144);
  paint.lineWidth = 3;
  paint.strokeStyle = color;
  paint.strokeRect(3, 3, 506, 144);
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.font = 'bold 54px "Malgun Gothic", sans-serif';
  paint.fillStyle = '#f4fffc';
  paint.fillText(label, 256, 78);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, toneMapped: false }));
}

function makeMarkers(scene) {
  const markers = new THREE.Group();
  scene.add(markers);
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeometry = new THREE.CylinderGeometry(.65, .65, .8, 16);
  const hitAreas = [];
  for (const [index, stop] of stops.entries()) {
    const pad = new THREE.Group();
    pad.position.set(stop.x, 0, stop.z);
    markers.add(pad);
    const material = new THREE.MeshBasicMaterial({ color: stop.color, transparent: true, opacity: .9 });
    const ring = mesh(pad, new THREE.RingGeometry(.48, .54, 44), material, 0, .036, 0);
    ring.rotation.x = -Math.PI / 2;
    const inner = mesh(pad, new THREE.RingGeometry(.39, .405, 44), material, 0, .034, 0);
    inner.rotation.x = -Math.PI / 2;
    mesh(pad, new THREE.OctahedronGeometry(.10), material, 0, .24, 0);
    const label = makeLabel(stop.name, stop.color);
    label.position.y = .65;
    label.scale.set(1.4, .41, 1);
    pad.add(label);
    const hitArea = mesh(pad, hitGeometry, hitMaterial, 0, .4, 0);
    hitArea.userData.stop = index;
    hitArea.userData.ring = material;
    hitAreas.push(hitArea);
  }
  return { markers, hitAreas };
}

export function createWorld() {
  const scene = new THREE.Scene();
  addSky(scene);
  const spin = addPlanet(scene);
  const crystal = createStation(scene);
  const { markers, hitAreas } = makeMarkers(scene);
  return { scene, spin, crystal, markers, hitAreas };
}
