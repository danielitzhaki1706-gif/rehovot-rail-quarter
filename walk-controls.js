import * as THREE from 'three';
export function walking(state,settings){
  const button=document.querySelector('#walk'),pad=document.querySelector('#walkPad'),canvas=state.renderer.domElement;
  const pressed=new Set(),euler=new THREE.Euler(0,0,0,'YXZ'),ray=new THREE.Raycaster();
  let active=false,drag=null,previous=0,ground=[];
  const base={
    '1985':{eye:[18.4,1.7,17.3],look:[39.4,2.1,-11.1]},
    '5090':{eye:[-36,2.25,-22],look:[26,9,8]}
  };
  const axes={ArrowUp:'forward',KeyW:'forward',ArrowDown:'back',KeyS:'back',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
  function setMode(on,interior=null){
    active=on?(interior?'inside':'walk'):false;pressed.clear();drag=null;previous=performance.now();state.controls.enabled=!on;
    button.setAttribute('aria-pressed',String(active==='walk'));document.querySelector('#inside').setAttribute('aria-pressed',String(active==='inside'));pad.hidden=active!=='walk';canvas.style.cursor=on?'grab':'';
    if(!on){state.dirty=true;return;}
    const pos=interior||base[state.config.id];
    if(!interior)settings.prepare();
    state.camera.position.fromArray(pos.eye);state.camera.lookAt(new THREE.Vector3(...pos.look));
    state.camera.near=.045;state.camera.updateProjectionMatrix();
    euler.setFromQuaternion(state.camera.quaternion,'YXZ');ground=[];
    state.root?.traverse(o=>{if(o.isMesh&&o.visible&&/Ground.*field|municipal.*orthophoto|משטח.החצר|ריצוף.אבן|שביל.ראשי/i.test(o.name))ground.push(o);});
    state.dirty=true;
  }
  const stop=()=>{if(active)setMode(false);};
  button.onclick=()=>{if(active){stop();settings.home();}else setMode(true);};
  canvas.addEventListener('pointerdown',e=>{if(!active||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';});
  canvas.addEventListener('pointermove',e=>{
    if(!active||drag?.id!==e.pointerId)return;
    euler.y-=(e.clientX-drag.x)*.0045;euler.x=THREE.MathUtils.clamp(euler.x-(e.clientY-drag.y)*.0045,-1.32,1.32);
    drag.x=e.clientX;drag.y=e.clientY;state.camera.quaternion.setFromEuler(euler);state.dirty=true;
  });
  const up=()=>{drag=null;canvas.style.cursor=active?'grab':'';};canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  window.addEventListener('keydown',e=>{if(!active)return;if(e.code==='Escape'){const indoor=active==='inside';stop();if(indoor)settings.returnFloor();else settings.home();return;}if(active==='walk'&&axes[e.code]&&e.target.tagName!=='SELECT'){e.preventDefault();pressed.add(axes[e.code]);}});
  window.addEventListener('keyup',e=>pressed.delete(axes[e.code]));window.addEventListener('blur',()=>pressed.clear());
  for(const b of pad.querySelectorAll('button')){b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pressed.add(b.dataset.move);});for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,()=>pressed.delete(b.dataset.move));}
  const ahead=new THREE.Vector3(),right=new THREE.Vector3(),move=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0),from=new THREE.Vector3();
  return {stop,inside:pos=>setMode(true,pos),mode:()=>active,active:()=>!!active,tick(now){
    const dt=Math.min(.08,(now-previous)/1000);previous=now;if(!active||!pressed.size)return;
    state.camera.getWorldDirection(ahead);ahead.y=0;ahead.normalize();right.crossVectors(ahead,state.camera.up).normalize();
    move.copy(ahead).multiplyScalar(Number(pressed.has('forward'))-Number(pressed.has('back'))).addScaledVector(right,Number(pressed.has('right'))-Number(pressed.has('left')));
    if(move.lengthSq()<.01)return;
    const p=state.camera.position;p.addScaledVector(move.normalize(),dt*4.1);
    from.set(p.x,30,p.z);ray.set(from,down);const hit=ray.intersectObjects(ground,false)[0];
    if(hit)p.y=THREE.MathUtils.lerp(p.y,hit.point.y+1.70,1-Math.exp(-dt*9.0));
    state.dirty=true;
  }};
}