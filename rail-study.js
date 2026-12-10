import {connectExtras} from './rail-extras.js';
import * as THREE from 'three';

const el=id=>document.getElementById(id);
const modes={floor:'קומות',facade:'חזיתות',section:'חתכים ופרטים'};
const heNumber=n=>n.toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
export function railStudio(api,metadata){
 const {state,switchAsset,clearOutlines,applyFloor,levels,selectPlan,toggleCut,resize,walk,initialFrame}=api;
 const rows=state.atlas.buildings.find(b=>b.id==='rail-a');
 const byId=new Map([...rows.floors,...rows.sections].map(v=>[v.id,v]));
 const maps={floor:rows.floors.map(v=>v.id),facade:metadata.facades.map(v=>v.sheet),section:rows.sections.map(v=>v.id).filter(id=>!metadata.facades.some(v=>v.sheet===id))};
 const ladder=(kind,item)=>{
    const ids=kind==='floor'?[...maps.floor].reverse():maps[kind];
    el('railLadderTitle').textContent=kind==='floor'?'20 מפלסים':kind==='facade'?'4 חזיתות':'5 חתכים ופרטים';
    const wrap=el('railRungs');
    if(wrap.dataset.kind!==kind){
      wrap.replaceChildren();
      for(const id of ids){const btn=document.createElement('button'),label=document.createElement('strong'),v=document.createElement('span');
        btn.type='button';btn.dataset.railItem=id;btn.onclick=()=>choose(id,view);
        const f=metadata.levels.find(row=>row.sheet===id);
        label.textContent=f?(f.id==='L00'?'קרקע':f.id):byId.get(id).name;
        v.textContent=f?(f.nominal>0?'+':'')+heNumber(f.nominal)+' מ׳':id.split('-').at(-1);
        v.dir='auto';btn.setAttribute('aria-label',byId.get(id).name+(f?', גובה '+v.textContent:''));btn.append(label,v);wrap.append(btn);
      }wrap.dataset.kind=kind;
    }
    let picked;for(const b of wrap.querySelectorAll('button')){const on=b.dataset.railItem===item;b.setAttribute('aria-current',on?'true':'false');if(on)picked=b}
    if(picked&&wrap.clientHeight){const top=picked.getBoundingClientRect().top-wrap.getBoundingClientRect().top+wrap.scrollTop;if(top<wrap.scrollTop||top+picked.offsetHeight>wrap.scrollTop+wrap.clientHeight)wrap.scrollTop=top-wrap.clientHeight*.47;}
    const fl=metadata.levels.find(f=>f.sheet===item);
    el('railSceneKind').textContent=kind==='floor'?'אטלס הקומות':kind==='facade'?'אטלס החזיתות':'חתכים ופרטים';
    el('railSceneName').textContent=byId.get(item).name;
    el('railSceneDatum').textContent=fl?'גובה מפלס '+heNumber(fl.nominal)+' מ׳':item;
 };
 const category=id=>Object.keys(maps).find(k=>maps[k].includes(id));
 const fallback={floor:'1603-AR-10-L00',facade:'1603-AR-20-East',section:'1603-AR-30-01'};
 let active=null,pending=0,view='solid',returnTo='phase-context',desired=null,last={...fallback};const requests=new Map();
 function lowerTools(){if(!el('tools').hidden)el('toolsBtn').click();selectPlan(false);walk.stop();toggleCut(false)}
 function display(open){
   document.body.dataset.rail=open?'source':'exterior';el('railDesk').hidden=!open;el('railTab').setAttribute('aria-pressed',String(open));el('homeTab').setAttribute('aria-pressed',String(!open));el('railDesk').inert=!open;
   // Force layout now so bounding boxes use the actual visible stage.
   resize();
 }
 function selectVisibleFloor(code){
   if(!state.floors.some(x=>x.id===code))throw Error('הקומה אינה זמינה במודל הקומות');
   el('plot').value='rail-a';levels(code);el('level').value=code;applyFloor(true);
 }
 function fitBox(box,dir,face){
   if(box.isEmpty())throw Error('לא נמצאה גאומטריה למבט');
   const target=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
   const dx=Math.abs(dir.x)>.9?size.z:size.x;
   const depth=Math.abs(dir.x)>.9?size.x:size.z;
   const fit=depth/2+1.14*Math.max(size.y/2,dx/(2*state.camera.aspect))/Math.tan(THREE.MathUtils.degToRad(state.camera.fov/2));
   state.controls.target.copy(target);state.camera.position.copy(target).addScaledVector(dir.normalize(),fit);state.controls.update();state.dirty=true;
 }
 function facadePose(item,flat){
   const reg=metadata.facades.find(v=>v.sheet===item),dir=new THREE.Vector3(reg.normal[0],0,-reg.normal[1]);
   const box=new THREE.Box3();let count=0;
   state.root.traverse(o=>{if(!o.isMesh)return;
    const show=flat?o.userData.orientation===reg.orientation:true;o.visible=show;
    if(show){o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));count++}
   });
   if(!count)throw Error('מישור החזית לא נמצא');
   if(!flat){
    // Basement slabs are much wider than the office block, and are invisible from the exterior.
    box.makeEmpty();state.root.traverse(o=>{if(!o.isMesh)return;const level=o.userData.levelId||o.name.match(/\b(B\d\d|L\d\d)/)?.[0];
      o.visible=!(level&&level.startsWith('B'));if(o.visible){o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}});
   }
   fitBox(box,dir,flat);
 }
 function updateAddress(item){
   const u=new URL(location.href);['building','item','asset','sheet','railView','railSheet','project'].forEach(k=>u.searchParams.delete(k));u.hash='';
   if(item){u.searchParams.set('railSheet',item);if(category(item)==='facade'&&view==='plane')u.searchParams.set('railView','plane')}
   else if(state.asset?.id&&state.asset.id!=='district')u.searchParams.set('asset',state.asset.id);
   history.replaceState(null,'',u);
 }
 function narrate(kind,item,model){
   const row=byId.get(item);el('railName').textContent=row.name;el('railCode').textContent=item;
   el('railImg').src=row.drawing.thumbnail||row.drawing.src;el('railImg').alt='גיליון '+row.name;
   el('railFull').href=row.drawing.original||row.drawing.src;
   el('railFullText').textContent=row.drawing.original?'פתיחת גיליון המקור ↗':'פתיחת הגיליון ברזולוציה מלאה ↗';
   el('railSourceDesc').textContent=kind==='floor'?'תוכנית קומה · סט בדיקת תכנון, מאי 2026':kind==='facade'?'גיליון חזית רשום לפי צירי הבניין · מאי 2026':'חתך או פרט מתוך סט מאי 2026';
   const room=kind==='floor'?state.interiors?.['rail-a/'+item.split('-').at(-1)]:null;el('railFloorTools').hidden=!room;el('railInk').hidden=!room?.planInk;el('railInside').hidden=!room;el('railInside').setAttribute('aria-pressed','false');el('railInside').textContent='מבט מתוך הקומה';el('railInk').setAttribute('aria-pressed',el('ink').getAttribute('aria-pressed')||'false');
   el('railSubmode').hidden=kind!=='facade';el('railFacts').replaceChildren();let comment='';
   const fact=(label,val)=>{const x=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=val;x.append(dt,dd);el('railFacts').append(x)};
   if(kind==='floor'){
     const f=metadata.levels.find(l=>l.sheet===item);
     fact('גובה מפלס בחתך',heNumber(f.nominal)+' מ׳');fact('גובה מוחלט',heNumber(f.absolute)+' מ׳');
     fact('פני רצפה במודל',heNumber(f.slab)+' מ׳');fact('תוכנית מקור',f.id);
     comment=f.note||'חתכי הבטון והעמודים נלקחו מגיליון הקומה. עובי התקרה הוא ערך ייצוגי.';
   }else if(kind==='facade'){
     const f=metadata.facades.find(v=>v.sheet===item);
     fact('כיוון המבט',f.hebrew);fact('צירי ייחוס',f.axes.join(' / '));
     comment=view==='plane'?'מוצג מישור ההיטל הרשום של החזית שנבחרה. ההיטל שטוח וממוקם בקצה קומת הייחוס L03.':'המבט פונה אל חזית המבנה בכיוון השרטוט. קווי המעטפת במודל הוקרנו על קומות L03–L13. עומקי הפרופילים דורשים פרטי ביצוע.';
   }else{fact('מודל מלווה','שלב א׳ · מאי 2026');comment='השרטוט נפתח לצד מבט כללי בבניין. אין במקורות המשולבים כאן מישור חיתוך רשום לפרט הנבחר.'}
   el('railFactsNote').textContent=comment;
   el('railPlane').setAttribute('aria-pressed',String(view==='plane'));el('railSolid').setAttribute('aria-pressed',String(view!=='plane'));
 }
 function configUi(item){
   const kind=category(item),list=maps[kind];ladder(kind,item);for(const b of document.querySelectorAll('[data-rail-mode]'))b.setAttribute('aria-pressed',String(b.dataset.railMode===kind));
   el('railChoice').replaceChildren(...list.map(id=>new Option(byId.get(id).name,id)));el('railChoice').value=item;
   el('railPrev').disabled=list[0]===item;el('railNext').disabled=list.at(-1)===item;
   narrate(kind,item);
 }
 async function choose(item,style=view){
   if(!byId.has(item))return;const kind=category(item);if(!kind)return;
   const step=++pending,already=!!active;if(!already){returnTo=state.asset?.id==='district'||state.asset?.id==='architect'||state.asset?.id==='option'?'district':'phase-context';lowerTools()}
   delete document.body.dataset.railSheet;active=item;last[kind]=item;view=style==='plane'?'plane':'solid';display(true);configUi(item);el('railLive').textContent='טוען את המבט…';
   const asset=kind==='floor'?'phase-a':kind==='facade'&&view==='plane'?'elevations':'phase-lines';
   // Remove legacy source deep links before loading. This panel owns source synchronization.
   api.query.delete('building');api.query.delete('item');selectPlan(false);
   try{
    if(!state.root||state.asset?.id!==asset){if(desired!==asset||!requests.has(asset)){desired=asset;const req=switchAsset(asset);requests.set(asset,req);req.finally(()=>{if(requests.get(asset)===req)requests.delete(asset)})}await requests.get(asset)}
    if(step!==pending||active!==item)return;
    if(!state.root||state.asset?.id!==asset)throw Error('המודל לא נטען');
    walk.stop();toggleCut(false);clearOutlines();selectPlan(false);resize();
    if(kind==='floor')selectVisibleFloor(metadata.levels.find(f=>f.sheet===item).id);
    else if(kind==='facade')facadePose(item,view==='plane');
    else{state.root.traverse(o=>o.visible=true);initialFrame()}
    configUi(item);updateAddress(item);el('railLive').textContent='המבט מסונכרן לגיליון';document.body.dataset.railSheet=item;
   }catch(e){if(step===pending)el('railLive').textContent='לא ניתן להציג את המבט. גיליון המקור זמין להלן.'}
 }
 async function leave(id){
   ++pending;active=null;desired=null;delete document.body.dataset.railSheet;display(false);lowerTools();
   if(state.asset?.id!==id||!state.root)await switchAsset(id);else{state.root.traverse(o=>o.visible=true);initialFrame()}
   updateAddress(null);el('railTab').focus();
 }
 el('railTab').onclick=()=>choose(last.floor,'solid');el('railExit').onclick=()=>leave(returnTo);
 for(const b of document.querySelectorAll('[data-rail-mode]'))b.onclick=()=>choose(last[b.dataset.railMode],'solid');
 el('railChoice').onchange=()=>choose(el('railChoice').value);el('railPrev').onclick=()=>choose(maps[category(active)][maps[category(active)].indexOf(active)-1]);el('railNext').onclick=()=>choose(maps[category(active)][maps[category(active)].indexOf(active)+1]);
 el('railPlane').onclick=()=>choose(active,'plane');el('railSolid').onclick=()=>choose(active,'solid');el('railReframe').onclick=()=>choose(active,view);
 el('homeTab').addEventListener('click',()=>{if(active)leave('district')});el('railJump').onclick=()=>choose(last.floor,'solid');
 for(const btn of document.querySelectorAll('[data-rail-destination]'))btn.onclick=async()=>{
  const id=btn.dataset.railDestination;lowerTools();if(active){++pending;active=null;display(false)}
  if(!state.root||state.asset?.id!==id)await switchAsset(id);if(!state.root||state.asset?.id!==id)return;
  if(btn.dataset.eye){walk.stop();state.controls.target.fromArray(JSON.parse(btn.dataset.look));state.camera.position.fromArray(JSON.parse(btn.dataset.eye));state.controls.update();state.dirty=true}else initialFrame();
  updateAddress(null);
 };
 el('railInside').onclick=()=>{if(!active||category(active)!=='floor')return;el('inside').click();const on=el('inside').getAttribute('aria-pressed')==='true';el('railInside').setAttribute('aria-pressed',String(on));el('railInside').textContent=on?'חזרה למבט הקומה':'מבט מתוך הקומה';el('railInk').setAttribute('aria-pressed',el('ink').getAttribute('aria-pressed'))};
 el('railInk').onclick=()=>{if(!active||category(active)!=='floor')return;el('ink').click();el('railInk').setAttribute('aria-pressed',el('ink').getAttribute('aria-pressed'))};
 const extras=connectExtras({el,api,metadata,isDesk:()=>!!active,openFloor:()=>choose(last.floor,'solid'),closeDesk:()=>{++pending;active=null;delete document.body.dataset.railSheet;display(false);updateAddress(null)}});
 return{initial(){
  const hash=location.hash.slice(1),h=new URLSearchParams(hash);
  let id=api.query.get('railSheet')||api.query.get('item')||h.get('item');if(byId.has(id))return choose(id,api.query.get('railView')||'solid');
  if(api.query.get('tab')==='floors'||['drawings','ziv-drawing-workspace','ziv-building-chooser-section'].includes(hash))return choose(last.floor,'solid');
  if(['film','tour','ziv-videos-section'].includes(hash))return extras.play(0);
  if(['environment','ziv-env-section','ziv-catalog-section'].includes(hash))extras.openSources();
  return null;
 }};
}
