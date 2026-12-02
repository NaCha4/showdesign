import * as T from '../../vendor/three/three.module.js';
import { broadcastLayer } from './venue.js?v=lounge-seating';
import { performanceBpm } from './sound.js?v=lounge-seating';

const PALETTES = {
  skin: ['#e1ab91', '#b77855', '#965838', '#d39b6e', '#f0c3a2', '#693b2e', '#c78b74'],
  hair: ['#1b1516', '#382320', '#15171c', '#543427', '#624132', '#262022'],
  fabric: ['#78484f', '#a58a67', '#526374', '#8d9272', '#463f50', '#39575e', '#aeb2b1', '#63453a', '#c4ac8e'],
  pants: ['#343b42', '#19232d', '#48434a', '#393f54', '#343439'],
};

function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const ball = new T.SphereGeometry(1, 24, 16);
const box = new T.BoxGeometry(1, 1, 1);
const materials = new Map();
function mat(color, roughness = .73, metalness = .03) {
  const key = `${color}/${roughness}/${metalness}`;
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
}
function mesh(parent, geometry, material, at, size = [1, 1, 1]) {
  const shape = new T.Mesh(geometry, material);
  shape.position.set(...at);
  shape.scale.set(...size);
  parent.add(shape);
  return shape;
}

function batchFixedParts(group, moving) {
  const batches = new Map();
  for (const child of group.children) {
    if (child.isGroup) batchFixedParts(child, moving);
    if (!child.isMesh || moving.has(child)) continue;
    if (!batches.has(child.material)) batches.set(child.material, []);
    batches.get(child.material).push(child);
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue;
    const forms = parts.map((part) => {
      part.updateMatrix();
      const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      return geometry.applyMatrix4(part.matrix);
    });
    const length = forms.reduce((n, form) => n + form.attributes.position.array.length, 0);
    const positions = new Float32Array(length);
    const normals = new Float32Array(length);
    let start = 0;
    for (const form of forms) {
      positions.set(form.attributes.position.array, start);
      normals.set(form.attributes.normal.array, start);
      start += form.attributes.position.array.length;
      form.dispose();
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    group.remove(...parts);
    group.add(new T.Mesh(geometry, material));
  }
}

function adjustLimb(object, start, end, width, thickness = width) {
  const direction = new T.Vector3(end[0]-start[0], end[1]-start[1], end[2]-start[2]);
  object.position.set((start[0]+end[0])/2, (start[1]+end[1])/2, (start[2]+end[2])/2);
  object.scale.set(width, direction.length() * .58, thickness);
  object.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
}

function createArtist({ skin, clothes, hair, bodyScale = 1, sitting = false }) {
  const root = new T.Group();
  root.scale.setScalar(bodyScale);
  const dermis = mat(skin, .71), cloth = mat(clothes, .79), trousers = mat('#202730', .91);
  const hairMat = mat(hair, .69), sole = mat('#1b1920', .85);
  const body = new T.Group();
  root.add(body);
  const hips = sitting ? .60 : .92;
  const shoulders = hips + .44;
  const torso = new T.LatheGeometry([
    new T.Vector2(.09, 0), new T.Vector2(.158, .04), new T.Vector2(.159, .13), new T.Vector2(.175, .28),
    new T.Vector2(.189, .386), new T.Vector2(.159, .434), new T.Vector2(.083, .463),
  ], 26);
  mesh(body, torso, cloth, [0, hips - .01, -.015], [1, 1, .64]);
  mesh(body, ball, trousers, [0, hips - .035, -.012], [.167, .125, .105]);
  mesh(body, ball, dermis, [0, shoulders + .052, .005], [.063, .086, .059]);
  mesh(body, new T.TorusGeometry(.067, .008, 7, 19), mat('#d5c3ad', .42, .27), [0, shoulders + .014, .006]).rotation.x = Math.PI / 2;

  const head = new T.Group();
  head.position.set(0, shoulders + .177, .008);
  body.add(head);
  mesh(head, ball, dermis, [0, .014, .007], [.098, .133, .088]);
  mesh(head, ball, dermis, [0, -.054, .031], [.084, .072, .064]);
  mesh(head, ball, dermis, [0, -.014, .091], [.021, .038, .024]);
  mesh(head, ball, dermis, [0, -.036, .102], [.024, .018, .018]);
  for (const side of [-1, 1]) {
    mesh(head, ball, dermis, [side*.097, .009, -.003], [.022,.034,.017]);
    mesh(head, ball, mat('#f4e7d5', .60), [side*.036, .029, .083], [.023, .009, .008]);
    mesh(head, ball, hairMat, [side*.037, .028, .090], [.009, .009, .005]);
    const brow = mesh(head, ball, hairMat, [side*.036, .048, .080], [.027, .004, .007]);
    brow.rotation.z = side*.11;
  }
  mesh(head, ball, mat('#814849'), [0, -.064, .086], [.033, .007, .009]);
  const crown = new T.SphereGeometry(1, 25, 16, 0, Math.PI * 2, 0, 1.83);
  mesh(head, crown, hairMat, [0, .035, -.013], [.102, .132, .096]);
  for (let i = 0; i < 5; i++) {
    const tuft = mesh(head, ball, hairMat, [-.067+i*.026,.119+(i%2)*.012,.015], [.04,.041,.067]);
    tuft.rotation.z = -.28 - i*.04;
  }

  const sleeves = [-1,1].map(() => mesh(body, ball, cloth, [0, 0, 0]));
  const forearms = [-1,1].map(() => mesh(body, ball, dermis, [0, 0, 0]));
  const hands = [-1,1].map(() => mesh(body, ball, dermis, [0, 0, 0], [.028,.056,.034]));
  for (const side of [-1,1]) {
    const x = side * .095;
    const knee = sitting ? [x, .40, .32] : [x + side*.033, .48, .041];
    const foot = [x + (sitting ? 0 : side*.057), .061, sitting ? .37 : .053];
    const upper = mesh(body, ball, trousers, [0,0,0]);
    const lower = mesh(body, ball, trousers, [0,0,0]);
    adjustLimb(upper, [x, hips, 0], knee, .085,.089);
    adjustLimb(lower, knee, foot, .063,.064);
    mesh(body, ball, sole, [foot[0], .052, foot[2]+.047], [.067,.051,.128]);
    for(let lace=0;lace<2;lace++) mesh(body, box, mat('#96919a'), [foot[0],.091,foot[2]+.043+lace*.021], [.052,.007,.007]);
  }
  return {
    root, body, head, shoulders,
    limbs: [...sleeves, ...forearms, ...hands],
    pose(index, elbow, hand) {
      const side = index ? 1 : -1;
      adjustLimb(sleeves[index], [side*.165, shoulders-.033, 0], elbow, .065, .062);
      adjustLimb(forearms[index], elbow, hand, .046, .040);
      hands[index].position.set(...hand);
      hands[index].rotation.x = -.32;
    },
  };
}

function mic(parent) {
  const steel = mat('#8e969e', .34, .72), charcoal = mat('#21242b');
  mesh(parent, new T.CylinderGeometry(.017, .017, 1.48, 12), charcoal, [0,.75,.37]);
  mesh(parent, new T.CylinderGeometry(.19,.22,.035,20), charcoal, [0,.021,.37]);
  const arm = mesh(parent, new T.CylinderGeometry(.015,.015,.31,12), steel, [0,1.53,.30]);
  arm.rotation.x = Math.PI / 2.65;
  const capsule = mesh(parent, ball, steel, [0,1.55,.195], [.042,.037,.062]);
  capsule.rotation.x = -.18;
}

function guitar(parent, bass = false) {
  const lacquer = mat(bass ? '#352b27' : '#b45c4a', .29, .19);
  const binding = mat('#e7c79a', .46, .37);
  const maple = mat('#79533c', .55);
  const black = mat('#1d1c29');
  const strings = mat('#d4dadc', .31, .80);
  const body = new T.Group();
  body.position.set(-.087,.956,.25);
  body.rotation.z = .26;
  parent.add(body);
  const profile = new T.Shape();
  profile.moveTo(-.24,-.19);
  profile.bezierCurveTo(-.34,-.15,-.26,-.028,-.22,.033);
  profile.bezierCurveTo(-.18,.084,-.31,.188,-.159,.197);
  profile.bezierCurveTo(-.07,.213,-.018,.125,.055,.137);
  profile.bezierCurveTo(.101,.157,.144,.200,.186,.152);
  profile.bezierCurveTo(.201,.102,.118,.052,.157,-.014);
  profile.bezierCurveTo(.224,-.10,.157,-.202,.012,-.227);
  profile.bezierCurveTo(-.081,-.245,-.17,-.22,-.24,-.19);
  mesh(body, new T.ExtrudeGeometry(profile, {depth:.064, bevelEnabled:true, bevelThickness:.015, bevelSize:.016, bevelSegments:2}), lacquer, [0,0,0]);
  mesh(body, box, black, [.043,.038,.073], [.32,.09,.016]);
  mesh(body, box, binding, [.06,.039,.083], [.10,.067,.019]);
  const length = bass ? .82 : .72;
  mesh(body, box, maple, [(length+.19)/2,.055,.028], [length,.069,.042]);
  mesh(body, box, black, [(length+.18)/2,.055,.053], [length,.063,.017]);
  mesh(body, box, binding, [length+.165,.055,.032], [.19,.092,.05]);
  for (let fret=0;fret<16;fret++) {
    const x=.17+length*(1-Math.pow(.943,fret+1))*.99;
    mesh(body, box, binding, [x,.055,.063], [.009,.068,.004]);
  }
  for(let i=0;i<(bass?4:6);i++){
    mesh(body, box, strings, [length*.43,.025+i*.011,.070], [length+.30,.0024,.0024]);
    const peg = mesh(body, new T.CylinderGeometry(.013,.017,.045,10), strings, [length+.09+i*.024,.114,.032]);
    peg.rotation.z = -.22;
  }
  for(const n of [0,1,2]) mesh(body, ball, binding, [-.12+n*.054,-.119,.081], [.017,.017,.008]);
  return body;
}

function drumKit(parent) {
  const wood = mat('#7f3d38', .43, .37), chrome = mat('#b9c4ce', .31, .75), skin = mat('#d9c9a9', .61);
  const cymbals = mat('#cbb072', .34, .74), black = mat('#19202c');
  function drum(x,y,z,radius,depth,vertical=true) {
    const piece = new T.Group();
    piece.position.set(x,y,z);
    if(!vertical) piece.rotation.x=Math.PI/2;
    parent.add(piece);
    mesh(piece,new T.CylinderGeometry(radius,radius,depth,32),wood,[0,0,0]);
    for (const sign of [-1,1]) {
      mesh(piece,new T.CylinderGeometry(radius*1.045,radius*1.045,.022,32),chrome,[0,sign*depth*.5,0]);
      mesh(piece,new T.CylinderGeometry(radius*.94,radius*.94,.016,32),skin,[0,sign*(depth*.5+.014),0]);
    }
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      mesh(piece,new T.CylinderGeometry(.013,.013,depth,10),chrome,[Math.sin(a)*radius,0,Math.cos(a)*radius]);
    }
  }
  drum(0,.336,.66,.34,.44,false);
  drum(-.315,.61,.28,.168,.16);
  drum(-.19,.849,.60,.19,.20);
  drum(.21,.81,.62,.21,.22);
  drum(.51,.48,.24,.245,.33);
  const moving = [];
  for(const [x,y,z,r] of [[-.55,1.02,.30,.25],[.58,1.17,.56,.29],[-.71,1.25,.59,.24]]){
    mesh(parent,new T.CylinderGeometry(.014,.019,y,12),chrome,[x,y/2,z]);
    const cymbal=mesh(parent,new T.LatheGeometry([
      new T.Vector2(.01,.020),new T.Vector2(.047,.053),new T.Vector2(r*.64,.016),new T.Vector2(r,0),
      new T.Vector2(r,-.008),new T.Vector2(.02,.004),
    ],36),cymbals,[x,y,z]);
    moving.push(cymbal);
    mesh(parent,ball,black,[x,y+.047,z],[.022,.033,.022]);
  }
  return moving;
}

function keyboard(parent) {
  const enamel = mat('#313943', .41,.31), ivory = mat('#e8d9c3'), dark = mat('#141827');
  mesh(parent,box,enamel,[0,1.02,.335],[1.28,.10,.45]);
  for(let i=0;i<23;i++) {
    const x=(i-11)*.052;
    mesh(parent,box,ivory,[x,1.078,.372],[.047,.023,.31]);
    if(i%7!==2&&i%7!==6) mesh(parent,box,dark,[x+.025,1.101,.300],[.028,.038,.196]);
  }
  for(const side of [-1,1]) {
    const leg=mesh(parent,box,enamel,[0,.51,.33],[.06,1.10,.07]);
    leg.rotation.z=side*.41;
    mesh(parent,box,enamel,[side*.228,.043,.33],[.072,.071,.58]);
  }
}

export function createBand(scene, { stage, planScale }) {
  const group = new T.Group();
  group.name = 'House band';
  scene.add(group);
  const stations = [
    { role:'vocal', x:.05,z:-6.75, skin:'#d7a188', clothes:'#d4bc94', hair:'#291e21', scale:1.06 },
    { role:'guitar', x:3.08,z:-7.72, skin:'#e7b190', clothes:'#9d4b55', hair:'#231e23', scale:1.04 },
    { role:'bass', x:-3.03,z:-7.70, skin:'#a26b4b', clothes:'#4f746f', hair:'#242023', scale:1.08 },
    { role:'key', x:5.13,z:-9.01, skin:'#b87d63', clothes:'#6e657e', hair:'#432e2b', scale:1.0 },
    { role:'drum', x:-.45,z:-9.60, skin:'#c78e72', clothes:'#42647a', hair:'#151b22', scale:1.03 },
  ];
  const artists = [];
  const moving = new Set();
  for (const info of stations) {
    const artist = createArtist({ skin:info.skin, clothes:info.clothes, hair:info.hair, bodyScale:info.scale, sitting:info.role==='drum' });
    const deck = new T.Group();
    const riser = info.role === 'drum' ? .23 : 0;
    deck.position.set(info.x * planScale, stage.height + riser, info.z * planScale);
    group.add(deck);
    if (riser) mesh(group,box,mat('#33323b'),[info.x * planScale,stage.height+riser/2,info.z * planScale+.28],[1.81,riser,1.7]);
    deck.add(artist.root);
    let gear;
    if(info.role==='vocal') mic(deck);
    if(info.role==='guitar'||info.role==='bass') gear = guitar(artist.root,info.role==='bass');
    if(info.role==='key') keyboard(deck);
    if(info.role==='drum') gear=drumKit(deck);
    const sticks = info.role==='drum' ? [-1,1].map(()=>mesh(artist.root,ball,mat('#e8c894'),[0,0,0])) : [];
    for (const limb of artist.limbs) moving.add(limb);
    for (const stick of sticks) moving.add(stick);
    if (info.role === 'drum') for (const cymbal of gear) moving.add(cymbal);
    artists.push({ ...artist, role:info.role, gear, sticks });
  }
  batchFixedParts(group, moving);
  group.traverse((object) => object.layers.enable(broadcastLayer));
  for (const artist of artists) {
    artist.pose(0,[-.24,artist.shoulders-.21,.10],[-.19,artist.shoulders-.44,.17]);
    artist.pose(1,[.24,artist.shoulders-.23,.10],[.19,artist.shoulders-.44,.17]);
  }
  return {
    group,
    animate(time) {
      const beat = time * Math.PI * 2 * (performanceBpm / 60);
      for (const [i, artist] of artists.entries()) {
        const { body, role, shoulders, head, gear, sticks } = artist;
        body.rotation.z = Math.sin(beat*.25+i)*.055;
        body.position.y = Math.sin(beat+i*.7)*.023;
        head.rotation.x = .045 + Math.sin(beat*.5+i)*.075;
        head.rotation.y = Math.sin(time*1.6+i)*.16;
        if (role==='vocal') {
          artist.pose(0,[-.26,1.02,.17],[-.15,1.22+Math.sin(beat*.5)*.11,.23]);
          artist.pose(1,[.20,1.22,.17],[.045,1.485,.208]);
        } else if (role==='drum') {
          for (const side of [-1,1]) {
            const n=side===1?1:0;
            const strike=Math.pow(Math.max(0,Math.sin(beat*(n?2:1)+side)),.48);
            const hand=[side*(.18+.10*strike),.92+.25*strike,.36+.10*(1-strike)];
            artist.pose(n,[side*.27,shoulders-.22,.18],hand);
            adjustLimb(sticks[n],hand,[hand[0]+side*.065,hand[1]+.18*strike-.083,hand[2]+.22],.010,.010);
            gear[n].rotation.z=Math.sin(beat*2)*strike*.055;
          }
        } else if (role==='key') {
          artist.pose(0,[-.28,1.10,.19],[-.24+.10*Math.sin(beat*.76),1.115,.39]);
          artist.pose(1,[.29,1.11,.15],[.24+.09*Math.sin(beat),1.114,.41]);
        } else {
          gear.rotation.z=.26+Math.sin(beat*.5+i)*.038;
          artist.pose(0,[-.24,1.02,.12],[-.055,.996+Math.sin(beat*2)*.063,.342]);
          artist.pose(1,[.33,1.07,.16],[.47+Math.sin(beat*.5+i)*.075,1.15,.291]);
        }
      }
    },
  };
}

const crowdParts = [
  ['cloth',0,1.145,0,.177,.25,.109,0],
  ['cloth',0,1.296,-.01,.218,.109,.115,0],
  ['pants',0,.905,-.005,.169,.114,.103,0],
  ['skin',0,1.408,.002,.057,.082,.053,0],
  ['skin',0,1.555,.017,.097,.131,.087,0],
  ['hair',0,1.625,-.014,.103,.085,.096,0],
  ['skin',0,1.546,.098,.019,.023,.025,0],
  ['skin',-.091,1.558,.014,.022,.036,.021,0],
  ['skin',.091,1.558,.014,.022,.036,.021,0],
  ['cloth',-.215,1.158,.012,.072,.159,.067,-.19],
  ['cloth',.215,1.158,.012,.072,.159,.067,.19],
  ['skin',-.239,.965,.047,.046,.131,.048,-.18],
  ['skin',.239,.965,.047,.046,.131,.048,.18],
  ['pants',-.097,.51,-.008,.085,.415,.083,-.027],
  ['pants',.097,.51,-.008,.085,.415,.083,.027],
  ['shoe',-.108,.063,.042,.070,.055,.129,0],
  ['shoe',.108,.063,.042,.070,.055,.129,0],
];

function audiencePerson(random, x, y, z, rotation, seated, lookDown = 0) {
  const pick = (list) => new T.Color(list[Math.floor(random()*list.length)]);
  return {x,y,z,rotation,seated,lookDown,scale:.88+random()*.22,width:.88+random()*.26,phase:random()*Math.PI*2,
    cloth:pick(PALETTES.fabric),pants:pick(PALETTES.pants),hair:pick(PALETTES.hair),skin:pick(PALETTES.skin),shoe:new T.Color('#231f26')};
}

export function createLoungeGuests(scene, { lounge, market, tables, railGuests, focus }) {
  const group = new T.Group();
  group.name = 'Lounge staff and guests';
  scene.add(group);
  const random = rng(68314);
  const diners = [];
  const spectators = [];
  const specs = [
    ...market.map((shop) => ({ x: shop.x + shop.width * .16, z: shop.front + 1.14, yaw: Math.PI, type: 'staff' })),
    ...market.map((shop) => ({ x: shop.x + shop.width * .26, z: shop.front - .87, yaw: 0, type: 'order' })),
  ];
  for (const [index, table] of tables.entries()) {
    for (const [seat, [x, z]] of table.stools.entries()) {
      if (seat !== index % 2 && index % 4 === 1) continue;
      const yaw = Math.atan2(table.x - x, table.y - z);
      if (index % 3 === 0 && seat === index % 2) {
        specs.push({ x, z, yaw, type: index % 2 ? 'eat' : 'drink', sitting: true });
      } else {
        diners.push(audiencePerson(random, x, lounge.level + .12, z, yaw, true));
      }
    }
  }
  for (const [index, {x, z}] of railGuests.entries()) {
    const yaw = Math.atan2(-x, focus.y - z);
    const pitch = Math.atan2(lounge.level + 1.55 - focus.height, Math.hypot(x, focus.y - z)) * .78;
    if (index < 4) specs.push({ x, z, yaw, pitch, type: 'rail' });
    else spectators.push(audiencePerson(random, x, lounge.level, z, yaw, false, pitch));
  }
  const diningCrowd = createAudiencePopulation(scene, diners, 'Lounge diners');
  const railCrowd = createAudiencePopulation(scene, spectators, 'Lounge rail spectators');
  const paperCup = new T.CylinderGeometry(.059,.044,.15,10);
  const snack = new T.CylinderGeometry(.068,.063,.078,10);
  const actors = specs.map(({x,z,yaw,pitch,type,sitting}, index) => {
    const scale = .88 + index % 4 * .047;
    const artist = createArtist({
      skin: PALETTES.skin[index % PALETTES.skin.length], hair: PALETTES.hair[(index * 3) % PALETTES.hair.length],
      clothes: type==='staff' ? '#283c42' : PALETTES.fabric[(index * 5) % PALETTES.fabric.length],
      bodyScale: scale, sitting,
    });
    artist.root.position.set(x,lounge.level + (sitting ? .74 - .60 * scale : 0),z);
    artist.root.rotation.y = yaw;
    group.add(artist.root);
    if(type==='staff') mesh(artist.body,box,mat('#c78f60'),[0,1.096,.095],[.25,.29,.021]);
    const held = type==='order' || type==='rail' ? null : mesh(artist.body,type==='eat' ? snack : paperCup,
      mat(type==='eat' ? '#cf9957' : ['#d7b590','#838d83','#da9e96'][index%3]),[0,0,0]);
    batchFixedParts(artist.root,new Set([...artist.limbs, ...(held ? [held] : [])]));
    return {artist,held,type,yaw,pitch,sitting,phase:index*1.58};
  });
  let prior = -1;
  return function animateLounge(time, visible, stationary, eye) {
    group.visible = visible;
    diningCrowd.group.visible = visible;
    railCrowd.group.visible = true;
    if (visible) diningCrowd.animate(time, eye, stationary);
    railCrowd.animate(time, visible ? eye : undefined, stationary);
    if (!visible || time-prior < .055) return;
    prior = time;
    for (const {artist,held,type,yaw,pitch,sitting,phase} of actors) {
      const t = stationary ? phase : time + phase;
      if (type === 'rail') {
        const lean = .028 * Math.sin(t * .69);
        artist.body.rotation.x = .055 + lean;
        artist.head.rotation.x = pitch + lean;
        artist.head.rotation.y = Math.sin(t * .58) * .13;
        artist.pose(0,[-.23,1.07,.19],[-.19,1.11,.43]);
        artist.pose(1,[.23,1.08,.19],[.19,1.12,.44]);
        continue;
      }
      const reach = type==='staff' || type==='order';
      const gesture = reach ? .5 + .5 * Math.sin(t*1.28) : Math.pow(.5 + .5 * Math.sin(t*.76),8);
      const height = sitting ? .25 : 0;
      const hand = [.19 - .12*gesture, 1.04 - height + (reach ? .13 : .42)*gesture, .24 + (reach ? .25 : -.08)*gesture];
      artist.pose(0,[-.23,1.08-height,.14],[-.15,1.03-height+.06*Math.sin(t),.27]);
      artist.pose(1,[.24,1.14-height,.12],hand);
      artist.head.rotation.y = Math.sin(t*.74)*.19;
      artist.root.rotation.y = yaw + Math.sin(t*.41)*.10;
      if (held) {
        held.position.set(hand[0],hand[1]+.08,hand[2]+.026);
        held.rotation.x = reach ? .32*gesture : -.45*gesture;
      }
    }
  };
}

export function createCrowd(scene, model) {
  const random = rng(8308);
  const people = [];
  for(const [name, slots] of Object.entries(model.standingSlots)){
    for(const [x,z] of slots){
      if(random()>.68) continue;
      const px=x+(random()-.5)*.44, pz=z+(random()-.5)*.44;
      const target=name==='rear'?model.rearViewAt(px,pz).target:{ x:0, y:model.stage.front };
      const face=Math.atan2(target.x-px,target.y-pz);
      people.push(audiencePerson(random,px,0,pz,face+(random()-.5)*.26,false));
    }
  }
  for(const row of model.rows) for(const seat of row.seats) {
    if(random()>.72) continue;
    people.push(audiencePerson(random,seat.x,seat.height,seat.y,seat.angle+Math.PI,true));
  }
  return createAudiencePopulation(scene, people, 'Audience');
}

function createAudiencePopulation(scene, people, name) {
  const group = new T.Group();
  group.name = name;
  scene.add(group);
  const material = new T.MeshStandardMaterial({ color:'#ffffff', roughness:.83 });
  function population(parts, form){
    const instances = parts.map(()=>{
      const shape=new T.InstancedMesh(form,material,people.length);
      shape.instanceMatrix.setUsage(T.DynamicDrawUsage);
      shape.instanceColor=new T.InstancedBufferAttribute(new Float32Array(people.length*3),3).setUsage(T.DynamicDrawUsage);
      // The world-space instances span all occupied levels.
      shape.frustumCulled=false;
      group.add(shape);
      return shape;
    });
    return {parts,instances,count:0};
  }
  const detailed=population(crowdParts.map((_,i)=>i),new T.SphereGeometry(1,16,12));
  const distant=population([0,2,4,5,13,14],new T.SphereGeometry(1,6,4));
  const transform = new T.Object3D();
  const rootRotation = new T.Quaternion();
  const up = new T.Vector3(0,1,0);
  let previous = -1;
  function animate(now, eye, stationary=false){
    if(now-previous<.082&&now>=previous) return;
    previous=now;
    const time=stationary?0:now;
    detailed.count=distant.count=0;
    for(const person of people){
      const {scale,width,phase,seated,lookDown}=person;
      const lodRadius=person.detail?15.5:13.5;
      person.detail=!!eye && (eye.x-person.x)**2+(eye.y-person.y-1.2)**2+(eye.z-person.z)**2<lodRadius**2;
      const bucket=person.detail?detailed:distant;
      const i=bucket.count++;
      rootRotation.setFromAxisAngle(up,person.rotation+Math.sin(time*1.5+phase)*.05);
      for(const [slot,part] of bucket.parts.entries()){
        const [palette,x,y,z,w,h,d,lean]=crowdParts[part];
        let height=y, depth=z, stretch=h;
        if(seated){
          height-=y>.9?.38:y*.29;
          depth+=part>=13&&part<=14?.142:part>=15?.265:0;
          if(part>=13&&part<=14)stretch*=.64;
        }
        const head = part >= 3 && part <= 8;
        if (lookDown && head) depth += .092;
        transform.position.set(x*scale*width+(y>.85?Math.sin(time*1.52+phase)*.028:0),height*scale,depth*scale);
        transform.position.applyQuaternion(rootRotation);
        transform.position.x+=person.x;
        transform.position.y+=person.y;
        transform.position.z+=person.z;
        const tilt = lookDown && head ? lookDown : part>=13&&part<=14&&seated ? -.23 : 0;
        transform.rotation.set(tilt,0,lean);
        transform.quaternion.premultiply(rootRotation);
        transform.scale.set(w*scale*width,stretch*scale,d*scale);
        transform.updateMatrix();
        bucket.instances[slot].setMatrixAt(i,transform.matrix);
        bucket.instances[slot].setColorAt(i,person[palette]);
      }
    }
    for (const bucket of [detailed,distant]) for(const object of bucket.instances){
      object.count=bucket.count;
      object.instanceMatrix.needsUpdate=true;
      object.instanceColor.needsUpdate=true;
    }
  }
  animate(0);
  group.visible=false;
  return {group, animate, total:people.length};
}
