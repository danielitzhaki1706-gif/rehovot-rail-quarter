import * as THREE from 'three';
export function makePlanInk(scene,invalidate){
  let lines=null,version=0;const cache=new Map();
  function clear(){
    version++;
    if(!lines)return;
    for(const line of lines.children){line.material.dispose();line.geometry.dispose();}
    lines.removeFromParent();lines=null;invalidate();
  }
  async function show(record){
    clear();const token=version;if(!record?.planInk)return;
    if(!cache.has(record.planInk))cache.set(record.planInk,fetch(record.planInk).then(r=>{if(!r.ok)throw Error('קווי תוכנית');return r.json();}));
    const data=await cache.get(record.planInk);
    if(token!==version)return;
    lines=new THREE.Group();lines.name='קווי גיליון המקור';scene.add(lines);
    const colors={partitions:0x475a59,glazing:0x116b85,symbols:0x865c32};
    for(const [role,rings] of Object.entries(data)){
      const coords=[];
      for(const ring of rings){
        for(let i=0;i<ring.length-2;i+=2)coords.push(ring[i],record.inkHeight,-ring[i+1],ring[i+2],record.inkHeight,-ring[i+3]);
      }
      if(!coords.length)continue;
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      lines.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:colors[role],transparent:true,opacity:.84,depthWrite:false})));
    }
    invalidate();
  }
  return {show,clear};
}