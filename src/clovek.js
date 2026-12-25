// človeška podoba za merilo (1,75 m): ena mreža z barvami oglišč, stopala na y=0, gleda proti +z. VIR: src/clovek.js
function clovek(){const P=[],N=[],C=[], up=new THREE.Vector3(0,1,0), V=(a)=>new THREE.Vector3(...a);
 const add=(g,barva,m)=>{g=g.toNonIndexed().applyMatrix4(m); const c=new THREE.Color(barva), p=g.attributes.position.array, n=g.attributes.normal.array; for(let i=0;i<p.length;i++){P.push(p[i]); N.push(n[i]);} for(let i=0;i<p.length;i+=3) C.push(c.r,c.g,c.b);};
 const obla=(s,r,b)=>add(new THREE.SphereGeometry(1,10,8),b,new THREE.Matrix4().compose(V(s),new THREE.Quaternion(),V(r)));
 const ud=(a,b,ra,rb,ba)=>{a=V(a); b=V(b); const d=b.clone().sub(a), l=d.length(); add(new THREE.CylinderGeometry(rb,ra,l,8,1,true),ba,new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5),new THREE.Quaternion().setFromUnitVectors(up,d.normalize()),V([1,1,1])));};
 const koza='#d9a582', majica='#d2553f', hlace='#35455c', cevelj='#3a2c25', lasje='#4a3020';
 for(const s of [-1,1]){const k=s*0.09, z=s*0.1; // noga v rahlem koraku, nasprotna roka
  ud([k,0.9,0],[k,0.49,z*0.6+0.03],0.092,0.062,hlace); obla([k,0.49,z*0.6+0.03],[0.062,0.062,0.062],hlace); ud([k,0.49,z*0.6+0.03],[k,0.07,z],0.062,0.045,hlace); obla([k*1.08,0.045,z+0.045],[0.048,0.045,0.13],cevelj);
  const r=s*0.182, e=[s*0.245,1.14,-z*0.5-0.02], w=[s*0.235,0.9,-z*1.1+0.05];
  obla([r,1.385,0],[0.057,0.06,0.058],majica); ud([r,1.39,0],e,0.056,0.045,majica); obla(e,[0.044,0.044,0.044],koza); ud(e,w,0.042,0.03,koza); obla([w[0],0.85,w[2]+0.01],[0.027,0.065,0.042],koza);}
 obla([0,0.9,0],[0.163,0.1,0.099],hlace);
 add(new THREE.LatheGeometry([[0.172,0.88],[0.15,1.04],[0.175,1.2],[0.205,1.34],[0.19,1.42],[0.1,1.475],[0.05,1.49]].map(q=>new THREE.Vector2(...q)),12),majica,new THREE.Matrix4().makeScale(1,1,0.62));
 ud([0,1.45,-0.005],[0,1.56,0.005],0.052,0.048,koza); obla([0,1.625,0.012],[0.078,0.11,0.092],koza); obla([0,1.61,0.103],[0.012,0.022,0.018],koza); obla([0,1.655,-0.012],[0.087,0.095,0.097],lasje);
 const g=new THREE.BufferGeometry(); [['position',P],['normal',N],['color',C]].forEach(([k,a])=>g.setAttribute(k,new THREE.Float32BufferAttribute(a,3)));
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.85})); m.name='Človek (1,75 m)'; m.castShadow=true; return m;}
