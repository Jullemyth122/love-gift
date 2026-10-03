"use client";
import { useEffect, useRef, useState } from 'react';
import { Gift, Stars } from 'lucide-react';
import type { BufferGeometry, NormalBufferAttributes } from 'three';
import type { GiftData } from '@/lib/gift';
export default function GiftScene({gift,motion=true}:{gift:GiftData['gift'];motion?:boolean}){
 const host = useRef<HTMLDivElement>(null); const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const element=host.current;if(!element)return;let disposed=false;let cleanup=()=>{};
  setFailed(false);
  import('three').then(T=>{
   if(disposed)return;
   let renderer: InstanceType<typeof T.WebGLRenderer>;
   try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});}catch{setFailed(true);return;}
   const scene=new T.Scene();const camera=new T.PerspectiveCamera(36,1,.1,100);camera.position.set(0,.4,8.5);camera.lookAt(0,.1,0);
   renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.domElement.setAttribute('aria-label','Interactive 3D gift. Drag to rotate.');renderer.domElement.setAttribute('role','img');element.appendChild(renderer.domElement);
   scene.add(new T.HemisphereLight(0xfff4ec,0x685061,2.8));const light=new T.DirectionalLight(0xffffff,4);light.position.set(3,5,5);scene.add(light);const rim=new T.DirectionalLight(0xff91b8,2);rim.position.set(-4,2,-3);scene.add(rim);
   const group=new T.Group();scene.add(group);
   const mat=(color:number,metalness=0)=>new T.MeshStandardMaterial({color,roughness:.36,metalness,side:T.DoubleSide});
   const mesh=(geo:BufferGeometry<NormalBufferAttributes>,material:InstanceType<typeof T.Material>,parent:InstanceType<typeof T.Group>=group)=>{const m=new T.Mesh(geo,material);parent.add(m);return m;};
   if(gift==='roses'){
    const colors=[0xe6a3b5,0xd85c80,0x9e294d,0xf2bfbb,0xe8859a,0xb64065,0xffc9c1];
    for(let i=0;i<7;i++){
     const a=i*Math.PI*2/6;const x=i===6?0:Math.cos(a)*.96;const y=i===6?.82:Math.sin(a)*.66+.7;const z=i===6?.48:Math.sin(a)*.16;
     const flower=new T.Group();flower.position.set(x,y,z);flower.rotation.set(-.15+x*.16,y*.2,x*-.2);group.add(flower);
     for(let ring=0;ring<3;ring++){const count=5+ring*3;for(let p=0;p<count;p++){const angle=p/count*Math.PI*2+ring*.7;const petal=mesh(new T.SphereGeometry(1,14,10),mat(colors[i]),flower);const radius=.10+ring*.135;petal.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius,.10-ring*.08);petal.scale.set(.20+ring*.055,.27+ring*.035,.09);petal.rotation.set(Math.sin(angle)*.65,Math.cos(angle)*-.65,angle-Math.PI/2);}}
     const start=new T.Vector3(0,-1.68,-.12);const end=new T.Vector3(x,y-.1,z-.12);const stem=mesh(new T.CylinderGeometry(.026,.032,start.distanceTo(end),7),mat(0x41694c));stem.position.copy(start.clone().add(end).multiplyScalar(.5));stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize());
     for(let j=0;j<2;j++){const leaf=mesh(new T.SphereGeometry(1,12,8),mat(j?0x3e6954:0x67805c));leaf.position.set(x+(j?-.26:.23),y-.45-j*.30,z-.25);leaf.scale.set(.17,.41,.035);leaf.rotation.z=x+(j?-.7:.7);}
    }
    const wrap=mesh(new T.CylinderGeometry(1.02,.23,1.45,6,1,true),new T.MeshStandardMaterial({color:0xf5e3cb,side:T.DoubleSide,roughness:.7}));wrap.position.set(0,-.9,-.17);wrap.rotation.z=-.08;
    const ribbon=mat(0x932549,.18);const band=mesh(new T.TorusGeometry(.29,.055,8,30),ribbon);band.position.set(0,-1.38,.12);band.rotation.x=Math.PI/2;
    for(const side of [-1,1]){const bow=mesh(new T.TorusGeometry(.26,.09,8,24),ribbon);bow.position.set(side*.23,-1.31,.35);bow.scale.set(1,.56,1);bow.rotation.z=side*.4;const tail=mesh(new T.BoxGeometry(.16,.65,.035),ribbon);tail.position.set(side*.18,-1.72,.3);tail.rotation.z=side*-.25;}
    group.rotation.x=-.06;
   } else if(gift==='surprise'){
    mesh(new T.BoxGeometry(1.9,1.55,1.65),mat(0xe9acbc)).position.y=-.35;
    mesh(new T.BoxGeometry(2.05,.27,1.8),mat(0xf5c8d3)).position.y=.57;
    for(const axis of [0,1]){const ribbon=mesh(new T.BoxGeometry(axis?.29:1.94,1.58,axis?1.69:.29),mat(0x91334e,.25));ribbon.position.y=-.34;const lidRibbon=mesh(new T.BoxGeometry(axis?.3:2.08,.29,axis?1.83:.3),mat(0x91334e,.25));lidRibbon.position.y=.57;}
    for(const side of [-1,1]){const bow=mesh(new T.TorusGeometry(.38,.10,12,36),mat(0x91334e,.25));bow.position.set(side*.29,.92,0);bow.scale.set(1,.7,1);bow.rotation.y=side*.35;}
    group.rotation.set(.2,-.4,0);
   }else{
    const shape=new T.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2;const r=i%2?.48:1.05; if(i===0)shape.moveTo(Math.cos(a)*r,Math.sin(a)*r);else shape.lineTo(Math.cos(a)*r,Math.sin(a)*r);}shape.closePath();
    const star=mesh(new T.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:true,bevelThickness:.10,bevelSize:.09,bevelSegments:3,steps:1}),mat(0xe6ba68,.65));star.position.z=-.12;
    const orbit=mesh(new T.TorusGeometry(1.65,.016,8,90),mat(0xebce97,.6));orbit.rotation.set(.75,.25,0);
    const little=mesh(new T.SphereGeometry(.14,16,12),mat(0xf8d5dd));little.position.set(1.55,.50,0);
   }
   const points=new Float32Array(70*3);for(let i=0;i<70;i++){points[i*3]=Math.sin(i*12.34)*3;points[i*3+1]=Math.cos(i*8.73)*3;points[i*3+2]=Math.sin(i*4.32)*2-1;}
   const particleGeo=new T.BufferGeometry();particleGeo.setAttribute('position',new T.BufferAttribute(points,3));const particles=new T.Points(particleGeo,new T.PointsMaterial({color:0xc78769,size:.033,transparent:true,opacity:.6}));scene.add(particles);
   const resize=()=>{const w=element.clientWidth,h=element.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};const observer=new ResizeObserver(resize);observer.observe(element);resize();
   let drag=false,lastX=0,lastY=0,targetX=group.rotation.x,targetY=group.rotation.y;const down=(e:PointerEvent)=>{drag=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);};const move=(e:PointerEvent)=>{if(!drag)return;targetY+=(e.clientX-lastX)*.008;targetX=Math.max(-.5,Math.min(.5,targetX+(e.clientY-lastY)*.004));lastX=e.clientX;lastY=e.clientY;if(!motion){group.rotation.set(targetX,targetY,0);renderer.render(scene,camera);}};const up=()=>{drag=false;};const lost=(e:Event)=>{e.preventDefault();setFailed(true);};renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointermove',move);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('pointercancel',up);renderer.domElement.addEventListener('webglcontextlost',lost);
   renderer.setAnimationLoop(motion?(time:number)=>{if(document.hidden)return;group.rotation.y+=(targetY+Math.sin(time*.0003)*.13-group.rotation.y)*.05;group.rotation.x+=(targetX-group.rotation.x)*.08;group.position.y=Math.sin(time*.001)*.05;particles.rotation.y=time*.00004;renderer.render(scene,camera);}:null);
   cleanup=()=>{renderer.setAnimationLoop(null);observer.disconnect();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointermove',move);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('pointercancel',up);renderer.domElement.removeEventListener('webglcontextlost',lost);scene.traverse(o=>{if(o instanceof T.Mesh || o instanceof T.Points){o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});renderer.dispose();renderer.domElement.remove();};
  }).catch(()=>{if(!disposed)setFailed(true);});return()=>{disposed=true;cleanup();};
 },[gift,motion]);
 return <div className="scene-wrap"><div className="three-host" ref={host} hidden={failed}/>{failed&&<div className="scene-fallback">{gift==='roses'?<img src="/bouquet.png" alt="Your rose bouquet"/>:gift==='stars'?<Stars size={120}/>:<Gift size={120}/>}<p>Your gift, in still mode</p></div>}</div>;
}

