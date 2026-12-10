export function connectExtras({el,api,metadata,closeDesk,isDesk,openFloor}){
 const {state,switchAsset,walk,initialFrame,resize}=api;
 const stops=[
  {id:'district',title:'המתחם מול המסילה',text:'חלופת פברואר 2024 מציגה את המגדלים והמשרדים יחד. תצלום הסביבה מיולי 2026.',eye:[-248,91,-271],look:[-2,63,12]},
  {id:'district',title:'בתוך החצר',text:'מבט מגובה הליכה בחצר חלופת 2024. החומרים והצמחייה המוצגים הם המחשה.',eye:[10,2.05,-4.5],look:[-23,6.6,25.9]},
  {id:'phase-context',title:'בניין המשרדים',text:'כאן עוברים לשלב א׳ לפי גיליונות מאי 2026. הבניין מוצג עם קווי החזית והחצר לפי המדידה.',eye:[-131,43,104],look:[36,27,-19]}
 ];
 let tour=null,version=0;
 function hideTools(){if(!el('tools').hidden)el('toolsBtn').click();if(!el('plan').hidden)el('closePlan').click()}
 function end(){version++;tour=null;el('railTour').hidden=true;el('railTourTab').setAttribute('aria-pressed','false');document.body.dataset.tour='off'}
 async function play(n){
  const v=++version;tour=n;const g=stops[n];if(isDesk())closeDesk();hideTools();walk.stop();el('railTour').hidden=false;el('railTourTab').setAttribute('aria-pressed','true');el('homeTab').setAttribute('aria-pressed','false');document.body.dataset.tour='on';el('railTourStep').textContent=(n+1)+' / '+stops.length;el('railTourTitle').textContent=g.title;el('railTourText').textContent=g.text;el('railTourPrev').disabled=n===0;el('railTourNext').disabled=n===stops.length-1;
  if(state.asset?.id!==g.id||!state.root)await switchAsset(g.id);if(v!==version||!state.root||state.asset?.id!==g.id)return;
  resize();state.root.traverse(o=>o.visible=true);state.controls.target.fromArray(g.look);state.camera.position.fromArray(g.eye);
  if(state.camera.aspect<.8&&n===0){const delta=state.camera.position.clone().sub(state.controls.target);state.camera.position.copy(state.controls.target).addScaledVector(delta,1.36)}
  state.controls.update();state.dirty=true;el('railTour').dataset.stop=String(n);
 }
 el('railTourTab').onclick=()=>play(0);el('railTourPrev').onclick=()=>play(Math.max(0,tour-1));el('railTourNext').onclick=()=>play(Math.min(stops.length-1,tour+1));el('railTourExit').onclick=()=>{end();el('homeTab').setAttribute('aria-pressed','true');initialFrame();el('railTourTab').focus()};
 el('homeTab').addEventListener('click',end);el('railTab').addEventListener('click',end);el('toolsBtn').addEventListener('click',end);for(const b of el('phaseSwitch').querySelectorAll('button'))b.addEventListener('click',end);
 el('railFilmOpen').onclick=()=>{el('railFilmDialog').showModal();const vid=el('railVideo');if(!vid.getAttribute('src')){vid.src=metadata.film.src;vid.poster=metadata.film.poster}};
 el('railFilmFull').href=metadata.film.full||metadata.film.src;el('railFilmClose').onclick=()=>el('railFilmDialog').close();el('railFilmDialog').addEventListener('close',()=>el('railVideo').pause());
 el('railSourcesBtn').onclick=()=>{hideTools();end();el('railSourcesDialog').showModal()};el('railSourcesClose').onclick=()=>el('railSourcesDialog').close();
 el('back').onclick=e=>{e.preventDefault();openFloor()};
 for(const item of metadata.environment){const a=document.createElement('a'),fig=document.createElement('figure'),cap=document.createElement('figcaption'),title=document.createElement('strong'),text=document.createElement('p');a.href=item.href;a.target='_blank';a.rel='noopener';const im=document.createElement('img');im.src=item.image;im.alt=item.title;im.loading='lazy';a.append(im);title.textContent=item.title;text.textContent=item.text;cap.append(title,text);fig.append(a,cap);el('railEnv').append(fig)}
 for(const item of metadata.sources){const a=document.createElement('a');a.href=item.url;a.target='_blank';a.rel='noopener';a.textContent=item.title+' ↗';el('railSourceLinks').append(a)}
 return{end,play,openSources:()=>el('railSourcesBtn').click()};
}
