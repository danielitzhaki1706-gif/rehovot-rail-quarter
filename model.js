import {railStudio} from './rail-study.js';
import * as THREE from 'three';
import {walking} from './walk-controls.js';
import {makePlanInk} from './plan-ink.js';
let walk,ink;
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {MeshoptDecoder} from './vendor/meshopt/meshopt_decoder.module.js';
const el=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const state={version:0,root:null,floors:[],config:null,asset:null,atlas:null,renderer:null,camera:null,scene:null,controls:null,cut:false,dirty:true};
const plane=new THREE.Plane(new THREE.Vector3(0,-1,0),1e4);
function message(text){el('status').textContent=text;el('status').hidden=!text;}
function options(select,items){
  select.replaceChildren(...items.map(([value,title])=>new Option(title,value)));
}
function applyFrame(centre,direction,radius){
  const {camera,controls}=state;
  const aspect=Math.min(camera.aspect,1.45);
  const distance=radius/Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.min(1,aspect)*1.10;
  camera.position.copy(centre).addScaledVector(direction.normalize(),distance);
  controls.target.copy(centre);controls.update();state.dirty=true;
}
function initialFrame(top=false){
  const a=state.asset,c=state.camera;
  const portraitPose=!top&&c.aspect<.8&&a.id==='district'&&state.config.id==='1985';
  const target=new THREE.Vector3(...(portraitPose?[-36,42,-113]:a.target));
  const direction=new THREE.Vector3(...(portraitPose?[62,56,-317]:a.eye)).sub(target);
  const adj=portraitPose?1.28:state.config.id==='5090'&&c.aspect<.8?Math.min(1.36,Math.max(1,1/c.aspect)):Math.max(1,1.22/c.aspect);
  if(top)applyFrame(target,new THREE.Vector3(0,1,.0001),a.radius);
  else {c.position.copy(target).addScaledVector(direction,adj);state.controls.target.copy(target);state.controls.update();}
  state.dirty=true;
}
function getFloor(o){
  const data=o.userData||{};
  if(typeof data.level==='number'&&data.plot!=null){
    const id=String(data.architectural_level??data.level);
    const variant=String(data.variant||'');
    const title=id==='M0'?'קומת ביניים מעל המסחר':id==='M3'?'קומת ביניים מעל קומה 3':variant.includes('roof')?(variant==='upper-roof'?'גג עליון':variant==='tech-roof'?'גג טכני':'גג'):id==='0'?'קומת קרקע':Number(id)<0?'מרתף '+(-Number(id)):'קומה '+id;
    return {node:o,plot:'p'+data.plot,id,name:title,order:data.level,sheet:'arch-'+String(data.ziv_sheet||'').padStart(4,'0')};
  }
  if(data.role && o.parent?.userData?.levelId === data.levelId)return null;
  let code=data.levelId||data.floor_code||data.floor||data.level_id||data.storey||data.level;
  const m=String(code??o.name).match(/(?:^|[^A-Za-z0-9])([BL][0-9]{2})(?![A-Za-z0-9])/i);
  if(m){
    code=m[1].toUpperCase();const n=Number(code.slice(1)),order=code[0]==='B'?-n:n;
    return {node:o,plot:'rail-a',id:code,order,name:order<0?'מרתף '+n:n===0?'קומת קרקע':'מפלס '+n,sheet:'1603-AR-10-'+code};
  }
  return null;
}
function floorsIn(plot){return state.floors.filter(f=>!plot||f.plot===plot);}
function pickSheet(id){
  if(!id||!Array.from(el('sheets').options).some(o=>o.value===id))return;
  el('sheets').value=id;showSheet();
}
function showSheet(){
  const s=allSheets().find(x=>x.item.id===el('sheets').value);if(!s)return;
  const d=s.item.drawing;el('sheetTitle').textContent=s.building.name+' · '+d.title;
  el('planImg').src=d.src;el('planImgLink').href=d.original||d.src;el('pdf').href=d.src;el('pdf').hidden=false;
}
function allSheets(){
  return state.atlas.buildings.flatMap(building=>[...(building.floors||[]),...(building.sections||[])].map(item=>({building,item})));
}
function selectPlan(open){
  el('plan').hidden=!open;el('planBtn').setAttribute('aria-pressed',String(open));
  if(open)showSheet();requestAnimationFrame(resize);
}
let outlines=[];
function clearOutlines(){
  for(const line of outlines){line.removeFromParent();line.geometry.dispose();line.material.dispose();}
  outlines=[];
}
function outlineMeshes(nodes){
  const drawn=new Set();
  for(const node of nodes)node.traverse(o=>{
    if(!o.isMesh||drawn.has(o)||!o.visible||o.geometry.attributes.position.count>115000)return;
    drawn.add(o);
    const line=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry,32),new THREE.LineBasicMaterial({color:0x425957,transparent:true,opacity:.60}));
    o.add(line);outlines.push(line);
  });
}
function roomPose(){
  if(!['district','phase-a','phase-lines'].includes(state.asset?.id))return null;
  return state.interiors?.[el('plot').value+'/'+el('level').value]||null;
}
function applyFloor(zoom=true){
  ink?.clear();el('ink').setAttribute('aria-pressed','false');el('ink').hidden=!roomPose()?.planInk;
  el('inside').hidden=!roomPose();
  clearOutlines();
  if(!state.root)return;
  const plot=el('plot').value,level=el('level').value;
  const filter=!!plot||!!level;
  if(!filter){
    state.root.traverse(o=>o.visible=true);if(zoom)initialFrame();state.dirty=true;return;
  }
  state.root.traverse(o=>{o.visible=true;});
  const match=state.floors.filter(x=>(!plot||x.plot===plot)&&(!level||x.id===level));
  const kept=new Set(match.map(f=>f.node));
  const hierarchy=new Set();
  for(const f of match){for(let n=f.node;n;n=n.parent)hierarchy.add(n);f.node.traverse(n=>hierarchy.add(n));}
  state.root.traverse(o=>{if(o.isMesh&&!hierarchy.has(o))o.visible=false;});
  const box=new THREE.Box3();
  for(const n of kept){n.traverse(o=>{if(o.isMesh&&o.visible){o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));}});}
  if(zoom&&!box.isEmpty()){
    const sphere=box.getBoundingSphere(new THREE.Sphere());applyFrame(sphere.center,level?new THREE.Vector3(.72,1.45,.77):new THREE.Vector3(1,.66,1.08),sphere.radius*.95);
  }
  if(level){outlineMeshes(kept);if(match[0])pickSheet(match[0].sheet);}state.dirty=true;
}
function levels(level=''){
  const plot=el('plot').value,items=floorsIn(plot);
  const dictionary=new Map(items.sort((a,b)=>a.order-b.order).map(x=>[x.id,x.name]));
  options(el('level'),[['','כל הקומות'],...dictionary]);el('levelLabel').hidden=!dictionary.size||(!plot&&state.config.id==='1985');
  el('level').value=dictionary.has(level)?level:'';
}
function prepareFloors(){
  state.floors=[];state.root.traverse(o=>{const f=getFloor(o);if(f)state.floors.push(f);});
  const ids=[...new Set(state.floors.map(f=>f.plot))].sort();
  options(el('plot'),[['','כל המגרשים'],...ids.map(id=>[id,id.startsWith('p')?'מגרש '+id.slice(1):'בניין שלב א׳'])]);
  el('plotLabel').hidden=ids.length<2;
  const qPlot=query.get('building'),qItem=query.get('item');
  el('plot').value=ids.includes(qPlot)?qPlot:ids.length===1?ids[0]:'';
  const candidate=state.floors.find(f=>f.sheet===qItem&&(!qPlot||qPlot===f.plot));
  levels(candidate?.id);if(candidate||(!el('plotLabel').hidden&&el('plot').value))applyFloor(true);
}
function batchParkTrees(root){
  const originals=[], batches=new Map();
  root.traverse(node=>{if(node.userData.park_tree)originals.push(node);});
  const relative=root.matrixWorld.clone().invert();
  for(const tree of originals){
    tree.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const key=mesh.geometry.uuid+'|'+mesh.material.uuid;
      if(!batches.has(key))batches.set(key,{geometry:mesh.geometry,material:mesh.material,transforms:[]});
      batches.get(key).transforms.push(relative.clone().multiply(mesh.matrixWorld));
    });
    tree.removeFromParent();
  }
  for(const {geometry,material,transforms} of batches.values()){
    const instance=new THREE.InstancedMesh(geometry,material,transforms.length);
    transforms.forEach((matrix,index)=>instance.setMatrixAt(index,matrix));
    instance.instanceMatrix.needsUpdate=true;
    instance.computeBoundingSphere();
    root.add(instance);
  }
}
function release(root){
  if(!root)return;const mats=new Set(),geos=new Set(),textures=new Set();
  root.traverse(o=>{if(!o.isMesh)return;if(o.isInstancedMesh)o.dispose();geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){mats.add(m);for(const x of Object.values(m))if(x?.isTexture)textures.add(x);}});
  root.removeFromParent();geos.forEach(x=>x.dispose());mats.forEach(x=>x.dispose());textures.forEach(x=>x.dispose());
}
function toggleCut(on){
  state.cut=on;el('cut').setAttribute('aria-pressed',String(on));el('clipLabel').hidden=!on;
  const a=state.asset;if(!a)return;
  const val=Number(el('clipHeight').value);plane.constant=val;
  el('metres').textContent=val.toFixed(1)+' מ׳';
  state.renderer.clippingPlanes=on?[plane]:[];state.dirty=true;
}
async function switchAsset(id){
  const version=++state.version,a=state.config.models.find(x=>x.id===id);if(!a)return;
  ink?.clear();el('ink').hidden=true;walk?.stop();el('walk').hidden=!['district','phase-context'].includes(a.id);state.asset=a;el('assets').value=id;el('source').textContent=a.source;
  el('plotLabel').hidden=true;el('levelLabel').hidden=true;el('inside').hidden=true;
  el('clipHeight').min=a.minHeight??0;el('clipHeight').max=a.maxHeight;el('clipHeight').value=a.maxHeight*.55;toggleCut(false);
  clearOutlines();message('טוען '+a.label+'…');release(state.root);state.root=null;
  state.renderer.toneMappingExposure=a.id==='phase-a'?.85:.94;initialFrame();const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  try{
    const g=await loader.loadAsync(a.url,e=>{if(version===state.version&&e.total)message('טוען '+Math.round(e.loaded/e.total*100)+'%');});
    for(const url of [...(a.overlay?[a.overlay]:[]),...(a.additions||[])]){
      const overlay=await loader.loadAsync(url);g.scene.add(overlay.scene);
    }
    if(version!==state.version){release(g.scene);return;}
    state.root=g.scene;state.scene.add(g.scene);g.scene.updateMatrixWorld(true);if(a.id==='district')batchParkTrees(g.scene);
    g.scene.traverse(o=>{if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){if(m.map)m.map.anisotropy=Math.min(state.renderer.capabilities.getMaxAnisotropy(),4);}});
    if(a.id==='basement-sheets'){g.scene.traverse(o=>{if(o.isMesh){const m=o.material;o.material=new THREE.MeshBasicMaterial({map:m.map,side:THREE.DoubleSide,toneMapped:false});m.dispose();}});}
    if(a.id==='phase-a'){
      const colors={Slab:0x596e72,Walls:0xbcae92,Columns:0x897352,DoorFrames:0x384a47};
      g.scene.traverse(o=>{if(!o.isMesh)return;const role=Object.keys(colors).find(k=>o.name.toLowerCase().includes(k.toLowerCase())||String(o.userData.role||'').toLowerCase().includes(k.toLowerCase()));if(role){const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)m.color?.setHex(colors[role]);}});
    }
    prepareFloors();message('');state.dirty=true;document.body.dataset.ready=id;
    if(query.get('item')){pickSheet(query.get('item'));selectPlan(true);}
  }catch(error){if(version===state.version)message('טעינת המודל נכשלה. '+error.message);}
}
function resize(){const div=el('canvas');if(!state.renderer||!div.clientWidth||!div.clientHeight)return;state.renderer.setSize(div.clientWidth,div.clientHeight,false);state.camera.aspect=div.clientWidth/div.clientHeight;state.camera.updateProjectionMatrix();state.dirty=true;}
async function init(){
  const fetchJSON=async url=>{const r=await fetch(url);if(!r.ok)throw Error(url+' '+r.status);return r.json();};
  [state.config,state.atlas,state.interiors]=await Promise.all([fetchJSON('models.json'),fetchJSON('atlas-data.json'),fetchJSON('interiors.json')]);
  const cfg=state.config;if(query.has('building'))el('back').href='./dossier.html?building='+encodeURIComponent(query.get('building'))+'&item='+encodeURIComponent(query.get('item')||'');el('name').textContent=cfg.title;document.title=cfg.title+' · מודל אדריכלי';
  options(el('assets'),cfg.models.map(m=>[m.id,m.label]));
  const all=allSheets();options(el('sheets'),all.map(s=>[s.item.id,s.building.name+' · '+s.item.name]));
  const scene=state.scene=new THREE.Scene();// Match the model horizon at any camera inclination; shader outputs display RGB.
  const studioSkydome=new THREE.Mesh(new THREE.SphereGeometry(8000,40,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'varying vec3 d;void main(){float h=normalize(d).y;vec3 haze=vec3(0.8941,0.9294,0.9255);vec3 blue=vec3(0.48,0.66,0.82);gl_FragColor=vec4(mix(haze,blue,smoothstep(0.0,0.42,h)),1.0);}'
  }));studioSkydome.renderOrder=-100;studioSkydome.frustumCulled=false;scene.add(studioSkydome);
  scene.fog=new THREE.Fog(0xe4edec,600,2800);
  const renderer=state.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  const camera=state.camera=new THREE.PerspectiveCamera(40,1,.08,13000);
  el('canvas').append(renderer.domElement);renderer.domElement.setAttribute('aria-label',cfg.title);
  const environ=new RoomEnvironment();const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(environ,.04).texture;scene.environmentIntensity=.42;environ.dispose();pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfffaf1,0xb3a68e,1.42));
  const sun=new THREE.DirectionalLight(0xfff3db,2.1);sun.position.set(-148,172,87);scene.add(sun);
  const controls=state.controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.09;controls.minDistance=.85;controls.maxDistance=2300;controls.maxPolarAngle=Math.PI*.96;
  controls.addEventListener('change',()=>{studioSkydome.position.copy(camera.position);const orbitDistance=camera.position.distanceTo(controls.target);scene.fog.near=Math.max(500,orbitDistance+125);scene.fog.far=scene.fog.near+2250;camera.near=Math.min(2.6,Math.max(.05,camera.position.distanceTo(controls.target)*.007));camera.updateProjectionMatrix();state.dirty=true;el('compass').querySelector('i').style.transform='rotate('+(-controls.getAzimuthalAngle()*180/Math.PI+(state.asset?.north||0))+'deg)';});
  new ResizeObserver(resize).observe(el('stage'));resize();
  ink=makePlanInk(scene,()=>state.dirty=true);
  el('ink').onclick=()=>{const active=el('ink').getAttribute('aria-pressed')==='true';el('ink').setAttribute('aria-pressed',String(!active));if(active)ink.clear();else ink.show(roomPose()).catch(()=>message('טעינת קווי הגיליון נכשלה'));};
  walk=walking(state,{prepare:()=>{el('plot').selectedIndex=0;levels();applyFloor(false);toggleCut(false);selectPlan(false);},home:()=>initialFrame(),returnFloor:()=>applyFloor(true)});
  renderer.setAnimationLoop(now=>{walk.tick(now);if(!walk.active())controls.update();if(state.dirty){renderer.render(scene,camera);state.dirty=false;}});
  el('assets').onchange=()=>{query.delete('item');query.delete('building');switchAsset(el('assets').value);};
  el('plot').onchange=()=>{walk.stop();levels();applyFloor();};el('level').onchange=()=>{walk.stop();applyFloor();};
  el('inside').onclick=()=>{
    if(walk.mode()==='inside'){walk.stop();applyFloor(true);return;}
    const r=roomPose();if(!r)return;clearOutlines();toggleCut(false);state.root.traverse(o=>o.visible=true);
    const chosen=floorsIn(el('plot').value).filter(f=>f.id===el('level').value);outlineMeshes(new Set(chosen.map(f=>f.node)));
    if(r.planInk){el('ink').setAttribute('aria-pressed','true');ink.show(r).catch(()=>{});}
    walk.inside({eye:[r.xy[0],r.eyeH,-r.xy[1]],look:[r.lookXY[0],r.eyeH+.04,-r.lookXY[1]]});
  };
  el('sheets').onchange=showSheet;el('planBtn').onclick=()=>selectPlan(el('plan').hidden);el('closePlan').onclick=()=>selectPlan(false);
  el('cut').onclick=()=>toggleCut(!state.cut);el('clipHeight').oninput=()=>toggleCut(true);
  el('help').onclick=()=>{el('guide').hidden=!el('guide').hidden;el('help').setAttribute('aria-expanded',String(!el('guide').hidden));};
  el('reset').onclick=()=>{walk.stop();el('plot').selectedIndex=0;levels();applyFloor(false);toggleCut(false);initialFrame();};
  el('top').onclick=()=>{walk.stop();if(el('level').value||el('plot').value){const direction=state.camera.position.distanceTo(controls.target);camera.position.copy(controls.target).add(new THREE.Vector3(0,direction,.001));controls.update();}else initialFrame(true);};
  const study=railStudio({state,switchAsset,clearOutlines,applyFloor,levels,selectPlan,toggleCut,resize,walk,initialFrame,query},await fetchJSON('rail-source.json'));
  const deep=study.initial();if(deep){await deep;return;}
  const requested=query.get('asset'),defaultId=query.get('building')==='rail-a'&&cfg.models.some(x=>x.id==='phase-a')?'phase-a':cfg.id==='1985'&&['arch-0037','arch-0038','arch-0039'].includes(query.get('item'))?'basement-sheets':cfg.models[0].id;
  await switchAsset(cfg.models.some(a=>a.id===requested)?requested:defaultId);
}
init().catch(e=>message('לא ניתן להציג את המודל בדפדפן הזה. '+e.message));
