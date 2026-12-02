import * as T from '../../vendor/three/three.module.js';

export function createShowLighting(scene, model, broadcastLayer) {
  const rig=new T.Group(); rig.name='Programmed concert lighting'; scene.add(rig);
  const steel=new T.MeshStandardMaterial({color:0x151a24,roughness:.46,metalness:.65});
  const body=new T.CylinderGeometry(.24,.30,.43,12);
  const yoke=new T.TorusGeometry(.34,.045,5,12,Math.PI);
  const lens=new T.CircleGeometry(.205,16);
  const beam=new T.CylinderGeometry(.035,1,1,14,1,true).translate(0,-.5,0);
  const beamTemplate=new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color()},strength:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,
    vertexShader:`varying float along; varying vec3 beamNormal, towardViewer;
      void main(){
        vec4 at=modelViewMatrix*vec4(position,1.);
        along=-position.y; beamNormal=normalMatrix*normal; towardViewer=-at.xyz;
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader:`uniform vec3 tint; uniform float strength;
      varying float along; varying vec3 beamNormal,towardViewer;
      void main(){
        float edge=abs(dot(normalize(beamNormal),normalize(towardViewer)));
        float soft=smoothstep(.015,.65,edge);
        float fade=(1.-smoothstep(.75,1.,along))*(1.-along*.42);
        gl_FragColor=vec4(tint,strength*soft*fade);
        #include <colorspace_fragment>
      }`,
  });
  const positions=[];
  for (let row=0;row<2;row++) for(let i=0;i<10;i++)
    positions.push({x:(i-4.5)*4.55,y:26.05,z:(row?-10.1:-6.13)*model.planScale,row,i});
  for(let i=0;i<6;i++) positions.push({x:(i-2.5)*5.6,y:model.stage.height+.37,z:model.stage.back+2.7,row:2,i});
  const fixtures=positions.map((position,index)=>{
    const mount=new T.Group(); mount.position.set(position.x,position.y,position.z);
    const housing=new T.Mesh(body,steel); mount.add(housing);
    const bracket=new T.Mesh(yoke,steel); bracket.rotation.x=Math.PI/2; bracket.position.y=.12; mount.add(bracket);
    const lampMaterial=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false});
    const lamp=new T.Mesh(lens,lampMaterial); lamp.rotation.x=Math.PI/2; lamp.position.y=-.223; mount.add(lamp);
    const material=beamTemplate.clone();
    const shaft=new T.Mesh(beam,material); shaft.position.y=-.24; mount.add(shaft);
    rig.add(mount);
    let light;
    if([2,7,12,17].includes(index)) {
      light=new T.SpotLight(0xffffff,0,70,.48,.78,1.6);
      light.position.copy(mount.position); light.layers.enable(broadcastLayer);
      scene.add(light,light.target);
    }
    return {...position,index,mount,shaft,material,lampMaterial,light};
  });
  const front=model.stageEdges.front.filter((_,i)=>i%2===0);
  const stripMaterial=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const strips=new T.InstancedMesh(new T.BoxGeometry(.68,.08,.15),stripMaterial,front.length);
  strips.name='Chasing stage-edge LEDs';
  strips.instanceColor=new T.InstancedBufferAttribute(new Float32Array(front.length*3),3);
  const transform=new T.Object3D();
  for(const [i,[x,z]] of front.entries()) {
    transform.position.set(x,model.stage.height+.035,z+.065); transform.updateMatrix();
    strips.setMatrixAt(i,transform.matrix);
  }
  rig.add(strips);
  const a=new T.Color(),b=new T.Color(),next=new T.Color(),tint=new T.Color();
  const target=new T.Vector3(),direction=new T.Vector3(),down=new T.Vector3(0,-1,0);
  return {
    update(score) {
      a.set(score.previousA).lerp(next.set(score.colorA),score.mix);
      b.set(score.previousB).lerp(next.set(score.colorB),score.mix);
      const moving=score.motion, energy=score.energy, phase=score.beat*Math.PI*.125*moving;
      for(const f of fixtures) {
        const {index,i,row,mount,shaft,material,lampMaterial,light}=f;
        const side=index%2?1:-1;
        const spread=(i-(row===2?2.5:4.5))/(row===2?2.5:4.5);
        let x=spread*(9+energy*16), y=model.stage.height+.2, z=-17;
        const mode=score.section.mode;
        if(row===2) {
          x=f.x+spread*(7+energy*10)+Math.sin(phase+index)*3*moving;
          y=35; z=f.z+9+Math.cos(phase*.5)*6*moving;
        } else if(mode==='intro'||mode==='break'||!score.playing) {
          x=spread*12+Math.sin(phase*.5+index*.25)*4*moving;
          z=-17+row*6;
        } else if(mode==='build') {
          x=spread*(5+score.progress*25);
          z=-8+Math.sin(phase+index*.35)*8*moving;
        } else if(mode==='chorus'||mode==='finale') {
          x=spread*(22+8*Math.sin(phase*.5))*side+Math.sin(phase+row*Math.PI)*12*moving;
          z=row===0?8+Math.cos(phase+i*.27)*12*moving:-18;
          y=row===0?2: model.stage.height+.2;
        } else {
          x=spread*18+Math.sin(phase+row*Math.PI)*11*moving;
          z=row===0?4+Math.sin(phase*.5+i*.2)*9*moving:-16;
        }
        target.set(x,y,z); direction.copy(target).sub(mount.position);
        const length=direction.length();
        mount.quaternion.setFromUnitVectors(down,direction.normalize());
        shaft.scale.set(.45+energy*1.3,length,.45+energy*1.3);
        tint.copy(index%2?a:b);
        const chase=.72+.28*Math.sin(phase*2+i*.8);
        material.uniforms.tint.value.copy(tint);
        material.uniforms.strength.value=score.playing?(.042+energy*.105)*chase+score.pulse*energy*.025:.022;
        lampMaterial.color.copy(tint).multiplyScalar(score.playing?.8+energy*.6:.36);
        if(light) {
          // Four real lights illuminate the band; the remaining beams are inexpensive haze geometry.
          light.target.position.set(Math.sin(phase*.5+index)*5*moving,model.stage.height,-20+row*3);
          light.color.copy(tint); light.intensity=score.playing?430+energy*520+score.pulse*100:170;
        }
      }
      for(let i=0;i<front.length;i++) {
        const wave=score.motion?.5+.5*Math.cos(i*.65-score.beat*Math.PI*.5):.5;
        tint.copy(a).lerp(b,i/(front.length-1)).multiplyScalar(score.playing?.4+wave*energy:.28);
        strips.setColorAt(i,tint);
      }
      strips.instanceColor.needsUpdate=true;
    },
  };
}
