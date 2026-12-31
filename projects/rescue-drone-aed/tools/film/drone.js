import * as T from '/three/build/three.module.js';
import { mergeVertices, toCreasedNormals } from '/three/examples/jsm/utils/BufferGeometryUtils.js';
export async function loadDrone(url){
 const d=await (await fetch(url)).json(); const root=new T.Group(); const nodes={}; const geo={};
 const LIGHT={'#127CB2':1};
 for(const h in d.parts) geo[h]=d.parts[h].map(m=>{let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(m.p.map(x=>x/1000)),3));g.setIndex(m.i);g=toCreasedNormals(g,.6);
   const c=new T.Color(m.c),lum=c.getHSL({}).l,hs=c.getHSL({});const glow=/^#(127CB2|2|0|1|3|4)/i.test('')||false;
   const teal=hs.h>.44&&hs.h<.56&&hs.s>.35&&lum>.12&&lum<.6;
   return [g,new T.MeshPhysicalMaterial({color:c,roughness:lum>.6?.28:.42,metalness:/silver|c0|b8/i.test(m.c)?0.2:.05,clearcoat:lum>.5||hs.s>.6?.7:.2,clearcoatRoughness:.2,emissive:teal?c:new T.Color(0),emissiveIntensity:teal?2.2:0})]});
 for(const c of d.comps){const o=new T.Group();for(const [g,m] of geo[c.h]){const x=new T.Mesh(g,m);x.castShadow=x.receiveShadow=true;o.add(x)}root.add(o);nodes[c.id]=o}
 const rot={};for(const j of d.joints)if(/^spin-/.test(j.id)){const t=j.child.connector.offset.translation.map(x=>x.literalMm/1000);rot[j.child.componentId]=new T.Vector3(...t)}
 const discs={};for(const id in rot){const g=new T.RingGeometry(.03,.229,64);const m=new T.MeshBasicMaterial({color:0x8fa3bb,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false});const s=new T.Mesh(g,m);s.position.copy(rot[id]).add(new T.Vector3(0,0,.012));discs[id]=s;nodes[id].add(s)}
 const A=new T.Quaternion(),B=new T.Quaternion(),va=new T.Vector3(),vb=new T.Vector3(),Q=new T.Quaternion(),Z=new T.Vector3(0,0,1),v=new T.Vector3();
 function pose(seq,k){const L=d[seq],x=Math.max(0,Math.min(1,k))*(L.length-1),i=Math.min(L.length-2,Math.floor(x)),u=x-i;for(const id in nodes){const p=L[i][id],q=L[i+1][id];va.fromArray(p.translationMm).multiplyScalar(.001);vb.fromArray(q.translationMm).multiplyScalar(.001);A.fromArray(p.rotation);B.fromArray(q.rotation);nodes[id].position.lerpVectors(va,vb,u);nodes[id].quaternion.slerpQuaternions(A,B,u)}}
 const LN=Object.keys(nodes).filter(k=>k.startsWith('c-line-'));let rope,top,bot0;
 function straight(k){if(!rope){pose('lower',1);root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),b=new T.Box3();for(const l of LN)b.union(new T.Box3().setFromObject(nodes[l]).applyMatrix4(inv));const c=b.getCenter(new T.Vector3());top=new T.Vector3(c.x,c.y,b.max.z);bot0=b.min.z;let m;nodes[LN[0]].traverse(o=>{if(o.isMesh)m=o.material});rope=new T.Mesh(new T.CylinderGeometry(.002,.002,1,10),m);rope.rotation.x=Math.PI/2;rope.castShadow=true;root.add(rope);pose('lower',k)}
  const on=k>.001&&k<.999;const bot=bot0+(1-k)*.672;for(const l of LN)nodes[l].visible=!on||false;rope.visible=on&&bot<top.z-.004;if(on){rope.position.set(top.x,top.y,(top.z+bot)/2);rope.scale.y=Math.max(.001,top.z-bot)}}
 function spin(angle,blur){let s=1;for(const id in rot){Q.setFromAxisAngle(Z,angle*s);const n=nodes[id],c=rot[id];v.copy(c).applyQuaternion(Q);v.subVectors(c,v).applyQuaternion(n.quaternion);n.position.add(v);n.quaternion.multiply(Q);discs[id].material.opacity=.16*blur;s=-s}}
 return {root,pose:(q,k)=>{pose(q,k);if(q==='lower')straight(k);else{for(const l of LN)nodes[l].visible=true;if(rope)rope.visible=false}},spin,nodes,data:d};
}
