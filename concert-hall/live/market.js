import * as T from '../../vendor/three/three.module.js';

export function createMarket(parent, { lounge, market, tables }, { boxBatch, sign, paintedTexture }) {
  const group = new T.Group();
  group.name = 'Third-floor food market';
  parent.add(group);
  const level = lounge.level;
  const box = new T.BoxGeometry(1, 1, 1);
  const cylinder = new T.CylinderGeometry(.5, .5, 1, 14);
  const tumbler = new T.CylinderGeometry(.5, .38, 1, 12, 1, true);
  const bottleNeck = new T.CylinderGeometry(.28, .5, 1, 10);
  const batches = new Map();
  const finishes = new Map();
  const material = (color, roughness = .58, metalness = .11) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const glow = (color) => new T.MeshBasicMaterial({ color, toneMapped: false });
  const finish = (color) => {
    if (!finishes.has(color)) finishes.set(color, material(color));
    return finishes.get(color);
  };
  const wood = material('#63382b', .43);
  const stone = material('#3a4852', .38);
  const iron = material('#131c24', .47, .31);
  const steel = material('#8f9da4', .26, .64);
  const brass = material('#a47040', .33, .57);
  const leather = material('#7d3941', .62);
  const footrest = new T.TorusGeometry(.191, .016, 6, 16).rotateX(Math.PI / 2);
  const pewter = material('#737c7e', .45, .38);
  const white = material('#f6e6cd', .49);
  const darkGlass = new T.MeshPhysicalMaterial({ color: '#9dcad1', transparent: true, opacity: .29, roughness: .18, depthWrite: false, side: T.DoubleSide });
  const satin = ['#da7440','#7bad63','#b53c54','#dfa65b','#edcf94','#688697'].map(finish);
  const ovenCoil = glow('#f09c49');
  const posLight = glow('#96c5a8');

  function put(mat, x, y, z, w, h, d, form = box, yaw = 0) {
    if (!batches.has(form)) batches.set(form, new Map());
    const finishesForShape = batches.get(form);
    if (!finishesForShape.has(mat)) finishesForShape.set(mat, []);
    finishesForShape.get(mat).push({ x, y: level + y, z, w, h, d, yaw });
  }

  function cup(x, y, z, liquid, scale = 1) {
    put(darkGlass,x,y+.10*scale,z,.12*scale,.20*scale,.12*scale,tumbler);
    put(liquid,x,y+.071*scale,z,.081*scale,.132*scale,.081*scale,cylinder);
    put(white,x+.024*scale,y+.181*scale,z,.028*scale,.025*scale,.033*scale);
  }

  function pizza(x, y, z, size) {
    put(white,x,y+.011,z,size*1.14,.022,size*1.14,cylinder);
    put(satin[0],x,y+.044,z,size,.051,size,cylinder);
    put(satin[4],x,y+.071,z,size*.88,.014,size*.88,cylinder);
    for (let i=0;i<7;i++) {
      const a=i*2.4;
      const r=size*(.15+(i%3)*.10);
      put(i%3?satin[2]:satin[1],x+Math.cos(a)*r,y+.083,z+Math.sin(a)*r,size*.118,.011,size*.118,cylinder);
    }
  }

  function burger(x, y, z, s) {
    for (const [height, radius, thickness, mat] of [
      [.02, .84, .036, satin[0]], [.054, .88, .02, satin[1]], [.079, .81, .030, wood],
      [.107, .86, .018, satin[4]], [.137, .86, .047, satin[3]], [.161, .57, .018, satin[3]],
    ]) {
      put(mat,x,y+height*s,z,.22*radius*s,thickness*s,.22*radius*s,cylinder);
    }
  }

  function board(shop) {
    const texture = paintedTexture(960, 360, (ctx, w, h) => {
      ctx.fillStyle = '#101923';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = shop.color;
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = shop.color;
      ctx.font = '700 28px ui-monospace, monospace';
      ctx.fillText(shop.sign + ' / MENU', 42, 65);
      ctx.fillStyle = '#fff1da';
      ctx.font = '650 41px "Malgun Gothic", system-ui, sans-serif';
      shop.menu.forEach((dish, i) => ctx.fillText(dish, 44, 127 + 59 * i, 866));
    });
    const menu = new T.Mesh(new T.PlaneGeometry(Math.min(3.15, shop.width*.44),1.24),
      new T.MeshBasicMaterial({ map: texture, toneMapped: false }));
    menu.rotation.y = Math.PI;
    menu.position.set(shop.x + shop.width * .23, level + 3.04, shop.front + .13);
    group.add(menu);
  }

  for (const shop of market) {
    const { x, y: z, front, width: w, depth: d } = shop;
    const accent = glow(shop.color);
    const accentFinish = material(shop.color, .36, .30);
    const back = z + d/2 - .14;
    put(iron,x,1.96,back,w,3.92,.16);
    put(iron,x,4.06,z,w+.06,.30,d+.10);
    put(brass,x,3.86,front+.02,w,.081,.091);
    put(accent,x,3.77,front+.02,w-.18,.037,.074);
    put(wood,x,.50,front+.35,w,.99,.70);
    put(stone,x,1.035,front+.35,w+.11,.13,.82);
    put(accent,x,.93,front-.02,w-.10,.035,.048);
    put(pewter,x,.12,front-.015,w,.11,.085);
    for (const side of [-1,1]) {
      put(brass,x+side*(w/2-.079),2.23,front+.069,.14,3.70,.17);
      put(wood,x+side*(w/2-.14),.92,back-.45,.28,1.84,.85);
    }
    for (let offset=-w/2+.20;offset<w/2;offset+=.21) {
      put(offset % .42 < .2 ? wood : brass,x+offset,.52,front-.014,.058,.74,.038);
    }
    sign(group,shop.name,x-w*.19,level+3.54,front-.021,Math.min(w*.48,4.2),Math.PI,shop.sign);
    sign(group,'픽업',shop.pickup.x,level+1.27,front+.21,.77,Math.PI,'PICK UP');
    board(shop);
    const [[qx,qz],[rx,rz]] = shop.queue;
    put(accent,(qx+rx)/2,.016,(qz+rz)/2,Math.hypot(rx-qx,rz-qz),.014,.052,box,-Math.atan2(rz-qz,rx-qx));
    put(steel,x+w*.37,1.19,front+.35,.39,.22,.275);
    put(posLight,x+w*.37,1.20,front+.203,.29,.13,.021);
    for (const offset of [-w*.37, w*.37]) {
      put(brass,x+offset,3.59,z,.045,.6,.045,cylinder);
      put(accentFinish,x+offset,3.26,z,.59,.22,.59,cylinder);
      put(accent,x+offset,3.147,z,.51,.025,.51,cylinder);
    }

    if (shop.id === 'bar') {
      for (const [shelf, h] of [1.15,1.66,2.25,2.88].entries()) {
        put(wood,x,h,back-.31,w-.55,.10,.69);
        put(accent,x,h-.062,back-.055,w-.88,.028,.051);
        for (let i=0;i<30;i++) {
          const bx=x+(i-14.5)*(w-.95)/30;
          const height=.19+(i%5)*.026;
          const glass=satin[(shelf+i)%satin.length];
          put(glass,bx,h+.058+height/2,back-.29,.137,height,.138,cylinder);
          put(glass,bx,h+.058+height+.045,back-.29,.078,.091,.078,bottleNeck);
          put(white,bx,h+.107+height*.41,back-.366,.096,.063,.014);
          put(brass,bx,h+.158+height,back-.29,.066,.026,.066,cylinder);
        }
      }
      for (const lane of [-2.4,1.8]) {
        put(steel,x+lane,1.122,front+.39,1.7,.042,.41);
        for (let i=0;i<5;i++) {
          const tapX=x+lane+(i-2)*.28;
          put(brass,tapX,1.31,front+.62,.075,.47,.075,cylinder);
          put(steel,tapX,1.48,front+.52,.091,.081,.22);
          put(iron,tapX,1.59,front+.57,.087,.16,.087,cylinder);
          cup(tapX,1.115,front+.295,satin[i%satin.length],1.29);
        }
      }
      for(let i=0;i<7;i++) put(steel,x+.17*i-.6,1.26,front+.57,.125,.32,.12,cylinder);
    } else if (shop.id === 'pizza') {
      put(wood,x-1.7,1.22,back-.38,3.20,.51,.7);
      put(brass,x-1.7,1.86,back-.30,3.15,.88,.73);
      put(iron,x-1.7,1.78,back-.691,2.45,.45,.058);
      put(ovenCoil,x-1.7,1.59,back-.73,2.26,.073,.033);
      for (let i=0;i<3;i++) pizza(x-1.8+i*.69,1.105,front+.37,.61);
      for (let i=0;i<3;i++) put(white,x+.52,1.15+i*.073,front+.37,.60,.063,.56);
    } else if (shop.id === 'grill') {
      put(pewter,x-1.28,1.17,back-.38,3.6,.18,.71);
      put(steel,x-1.28,2.78,back-.40,3.7,.32,1.06);
      for(let i=0;i<13;i++) put(iron,x-2.76+i*.24,1.28,back-.38,.068,.052,.62);
      for(let i=0;i<5;i++) {
        burger(x-1.68+i*.39,1.105,front+.38,1.28);
        put(white,x+1.2+i*.22,1.20,front+.36,.16,.15,.16,tumbler);
        for(const offset of [-.038,.04]) put(satin[4],x+1.2+i*.22+offset,1.31,front+.36,.022,.16,.025);
      }
    } else {
      put(steel,x-1.36,1.41,back-.36,1.77,.76,.64);
      put(iron,x-1.36,1.26,back-.74,.73,.20,.065);
      put(brass,x-1.36,1.47,back-.73,.92,.048,.06);
      put(darkGlass,x+.32,1.39,front+.46,2.7,.52,.52);
      for (let i=0;i<7;i++) {
        put(white,x-.87+i*.40,1.15,front+.43,.34,.068,.32);
        put(satin[(i+2)%satin.length],x-.87+i*.40,1.23,front+.43,.245,.12,.238,cylinder);
      }
      for(let i=0;i<3;i++) cup(x-2.18+i*.21,1.11,front+.33,wood,.96);
    }
  }

  for (const [i, {x,y:z,stools}] of tables.entries()) {
    const top = lounge.tableHeight + .05;
    if(i%3===0) pizza(x+.29,top,z+.36,.48);
    else if(i%3===1) {
      put(white,x+.24,top+.015,z+.35,.48,.03,.36);
      burger(x+.18,top+.032,z+.34,1.08);
      burger(x+.38,top+.032,z+.36,.91);
    } else {
      put(white,x+.23,top+.020,z+.36,.36,.04,.34,cylinder);
      put(satin[2],x+.23,top+.092,z+.36,.21,.115,.21,cylinder);
    }
    cup(x-.32,top,z+.26,satin[(i+3)%satin.length],1.14);
    cup(x+.20,top,z-.38,satin[(i+1)%satin.length],.87);
    put(white,x-.18,top+.011,z-.28,.23,.021,.18,box,i*.8);
    for (const [sx, sz] of stools) {
      put(iron,sx,.028,sz,.45,.055,.45,cylinder);
      put(steel,sx,.302,sz,.086,.57,.086,cylinder);
      put(brass,sx,.242,sz,1,1,1,footrest);
      put(brass,sx,.65,sz,.49,.059,.49,cylinder);
      put(leather,sx,.699,sz,.50,.08,.50,cylinder);
    }
  }
  for (const [form, byMaterial] of batches) {
    for (const [mat, entries] of byMaterial) boxBatch(group, entries, mat, form);
  }
  return group;
}

export function createLoungeServing(camera) {
  const held = new T.Group();
  held.visible = false;
  camera.add(held);
  const cup = new T.CylinderGeometry(.055, .043, .18, 18);
  const round = new T.CylinderGeometry(.5, .5, 1, 16);
  const finishes = new Map();
  function piece(group, color, geometry, y, width=1, height=1) {
    if (!finishes.has(color)) finishes.set(color, new T.MeshStandardMaterial({ color, roughness: .55 }));
    const mesh = new T.Mesh(geometry, finishes.get(color));
    mesh.position.y = y;
    mesh.scale.set(width, height, width);
    group.add(mesh);
    return mesh;
  }
  const models = Object.fromEntries(['bar','pizza','dessert','grill'].map((station) => {
    const group = new T.Group();
    group.visible = false;
    held.add(group);
    return [station, group];
  }));
  piece(models.bar, '#bf7350', cup, .048);
  piece(models.bar, '#ffe1b3', round, .138, .104, .012);
  piece(models.bar, '#f6c981', round, .15, .052, .009).position.x = -.026;
  piece(models.pizza, '#c98548', round, .019, .23, .030);
  piece(models.pizza, '#f4bf69', round, .038, .21, .012);
  for (const x of [-.053, 0, .056]) piece(models.pizza, '#a84547', round, .047, .040, .006).position.x = x;
  piece(models.dessert, '#e2a7a5', cup, .033, .93, .76);
  piece(models.dessert, '#f1c7c9', new T.SphereGeometry(.048, 16, 10), .101);
  for (const [color,y,d,h] of [['#c78950',.016,.139,.029],['#7ea16a',.034,.146,.013],
    ['#7d4830',.047,.138,.020],['#e59e53',.064,.148,.017],['#db9b53',.083,.136,.027]]) {
    piece(models.grill,color,round,y,d,h);
  }
  let active = null;
  let tastedAt = Infinity;
  return {
    hold(station) {
      active = station;
      tastedAt = Infinity;
      for (const [id, group] of Object.entries(models)) group.visible = id === station;
    },
    taste() { tastedAt = performance.now() / 1000; },
    update(time, visible, stationary) {
      const elapsed = time - tastedAt;
      if (elapsed > 1.25) active = null;
      held.visible = visible && !!active;
      if (!held.visible) return;
      const lift = stationary ? 0 : Math.sin(Math.PI * Math.max(0, elapsed) / 1.25);
      held.position.set(.27 - .15 * lift, -.32 + .20 * lift, -.66 + .13 * lift);
      held.rotation.set(-.20 * lift, -.13, -.13 * lift);
    },
  };
}
