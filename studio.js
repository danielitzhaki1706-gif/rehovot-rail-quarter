const $=id=>document.getElementById(id);
const toggleTools=(open)=>{document.body.dataset.panel=open?'open':'closed';$('tools').hidden=!open;$('toolsBtn').setAttribute('aria-expanded',String(open));};
$('toolsBtn').addEventListener('click',()=>{const open=$('tools').hidden;if(open&&!$('plan').hidden)$('closePlan').click();toggleTools(open)});
$('homeTab').addEventListener('click',()=>{toggleTools(false);if(!$('plan').hidden)$('closePlan').click();$('reset').click()});
$('galleryBtn').addEventListener('click',()=>{$('galleryDialog').showModal()});
$('exitGallery').addEventListener('click',()=>$('galleryDialog').close());
$('galleryDialog').addEventListener('click',e=>{if(e.target===$('galleryDialog')&&!e.target.matches(':hover'))e.target.close()});
$('planBtn').addEventListener('click',()=>{if(!$('tools').hidden)toggleTools(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('galleryDialog').open){if(!$('plan').hidden){$('closePlan').click();$('planBtn').focus()}else if(!$('tools').hidden){toggleTools(false);$('toolsBtn').focus()}}});
// Honor links saved before the model became the homepage.
const oldAnchor=location.hash.slice(1);
if(oldAnchor==='gallery'){if(!$('galleryDialog').open)$('galleryDialog').showModal()}
else if(['film','drawings','environment','cover'].includes(oldAnchor)||/^ziv-[a-z-]+$/.test(oldAnchor)||/^building=/.test(oldAnchor)){
 location.replace('./dossier.html'+location.search+location.hash);
}
if($('phaseSwitch')){
 const phaseButtons=[...$('phaseSwitch').querySelectorAll('button')];
 const phaseState=()=>{for(const b of phaseButtons){b.disabled=!$('assets').options.length;b.setAttribute('aria-pressed',String($('assets').value===b.dataset.phase))}};
 for(const b of phaseButtons)b.onclick=()=>{if(!$('assets').options.length)return;const to=b.dataset.phase;if($('assets').value!==to){$('assets').value=to;$('assets').dispatchEvent(new Event('change'))}phaseState()};
 $('assets').addEventListener('change',phaseState);new MutationObserver(phaseState).observe(document.body,{attributes:true,attributeFilter:['data-ready']});new MutationObserver(phaseState).observe($('assets'),{childList:true});phaseState();
}
