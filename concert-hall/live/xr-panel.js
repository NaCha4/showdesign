import * as T from '../../vendor/three/three.module.js';

function graphic(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return { texture, ctx };
}

export function createXRPanel(scene, destinations, action) {
  const node = new T.Group();
  node.name = 'In-world concert menu';
  const hits = [];
  const w = 1.54;
  const rows = Math.ceil((destinations.length + 6) / 2);
  const h = Math.max(1.45, .45 + rows * .177);
  const title = graphic(864, Math.ceil(864 * h / w), (ctx) => {
    const height = ctx.canvas.height;
    ctx.fillStyle = '#152029';
    ctx.fillRect(0,0,864,height);
    ctx.strokeStyle = '#aa865f';
    ctx.lineWidth = 4;
    ctx.strokeRect(5,5,854,height-10);
    ctx.fillStyle = '#edbf8b';
    ctx.font = '700 24px monospace';
    ctx.fillText('CURVE  /  CONCERT HALL',47,58);
    ctx.fillStyle = '#fbead6';
    ctx.font = '700 48px "Malgun Gothic", sans-serif';
    ctx.fillText('공연장 메뉴',44,123);
    ctx.font = '500 24px "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#c5b8aa';
    ctx.fillText('트리거로 선택 · 그립으로 메뉴 열기',48,167);
  });
  node.add(new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:title.texture,toneMapped:false})));
  const items = [
    ...destinations.map(({ id, label }) => ({ id, label })),
    {id:'show',label:'공연 시작',primary:true},
    {id:'crowd',label:'관객 추가'},
    {id:'mute',label:'음소거'},
    {id:'effects',label:'차분한 효과'},
    {id:'close',label:'메뉴 닫기'},
    {id:'exit',label:'VR 나가기'},
  ];
  for (const [index,item] of items.entries()) {
    const printed=graphic(344,91,()=>{});
    const material=new T.MeshBasicMaterial({map:printed.texture,toneMapped:false});
    const key=new T.Mesh(new T.PlaneGeometry(.654,.168),material);
    key.position.set(index%2===0?-.349:.349,h/2-.415-Math.floor(index/2)*.177,.012);
    key.userData.action=item.id;
    node.add(key);
    hits.push(key);
    Object.assign(item,printed,{key});
  }
  scene.add(node);
  node.visible=false;
  let hovered=null;
  let state={playing:false,crowd:false,muted:false,where:''};

  function draw() {
    for(const item of items){
      const {ctx,primary,id}=item;
      const selected=state.where===id||id==='crowd'&&state.crowd||id==='mute'&&state.muted;
      ctx.fillStyle=primary?'#edbe88':selected?'#544033':'#243543';
      ctx.fillRect(0,0,344,91);
      ctx.lineWidth=hovered===id?6:2;
      ctx.strokeStyle=hovered===id?'#fff0cb':'#9c8166';
      ctx.strokeRect(3,3,338,85);
      ctx.fillStyle=primary?'#251717':'#ffefdf';
      ctx.font='700 32px "Malgun Gothic", sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      const label = id==='show'&&state.playing?'공연 종료':id==='crowd'&&state.crowd?'관객 제거':
        id==='mute'&&state.audioBlocked?'소리 켜기':id==='mute'&&state.muted?'음소거 해제':
        id==='effects'&&state.calm?'역동적인 효과':item.label;
      ctx.fillText(label,172,46,304);
      item.texture.needsUpdate=true;
    }
  }
  draw();
  const horizontal=new T.Vector3();
  return {
    node,
    hits,
    update(next){ state=next; draw(); },
    hover(next){
      const id=next?.userData.action??null;
      if(id!==hovered){hovered=id; draw();}
    },
    open(head,forward){
      horizontal.set(forward.x,0,forward.z);
      if(horizontal.lengthSq()<.01) horizontal.set(0,0,-1);
      horizontal.normalize();
      node.position.copy(head).addScaledVector(horizontal,1.83);
      node.position.y-=.14;
      node.lookAt(head.x,node.position.y,head.z);
      node.visible=true;
    },
    close(){ node.visible=false; this.hover(null); },
    activate(object){ action(object.userData.action); },
  };
}
