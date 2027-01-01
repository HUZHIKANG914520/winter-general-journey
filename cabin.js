(() => {
  'use strict';
  const $=selector=>document.querySelector(selector);
  const room=$('#cabin'),stage=$('#cabin-stage'),closeup=$('#cabin-closeup');
  const windowSnow=$('#window-snow'),closeSnow=$('#closeup-snow'),lights=$('#cabin-lights');
  const magicSnow=$('#cabin-magic-snow'),magicContext=magicSnow.getContext('2d'),fireplace=$('#cabin-fireplace');
  const snowContext=windowSnow.getContext('2d'),closeContext=closeSnow.getContext('2d');
  const lightContext=lights.getContext('2d');
  $('#cabin-background').src=GardenAssets?.cabin||'assets/cabin-clean.webp';
  $('#fireplace-scene').src=GardenAssets?.cabin||'assets/cabin-clean.webp';
  const sky=GardenAssets?.valley||'assets/valley.webp';
  $('#cabin-window-sky').src=sky;$('#closeup-sky').src=sky;
  let elapsed=0,last=0,mobileCenter=570,drag=null,snowBoostUntil=-1;
  const compact=()=>innerWidth<=850&&innerHeight>innerWidth;
  const flakes=Array.from({length:150},()=>({
    x:Math.random(),y:Math.random(),phase:Math.random()*Math.PI*2,
    speed:.025+Math.random()*.095,radius:.4+Math.pow(Math.random(),2)*1.9
  }));
  const sparkles=Array.from({length:100},()=>({
    x:260+Math.random()*340,y:115+Math.random()*440,
    phase:Math.random()*8,radius:.4+Math.random()*1.6
  }));
  function resize(){
    const w=innerWidth,h=innerHeight,scale=Math.max(w/1280,h/720);
    const center=compact()?mobileCenter:640;
    stage.style.setProperty('--cabin-scale',scale);
    stage.style.setProperty('--cabin-x',(w/2+(640-center)*scale)+'px');
    const pixel=Math.min(devicePixelRatio||1,1.5);
    closeSnow.width=Math.round(w*pixel);closeSnow.height=Math.round(h*pixel);
    closeContext.setTransform(pixel,0,0,pixel,0,0);
    magicSnow.width=Math.round(w*pixel);magicSnow.height=Math.round(h*pixel);
    magicContext.setTransform(pixel,0,0,pixel,0,0);
  }
  window.addEventListener('resize',resize);resize();
  function drawSnow(ctx,w,h,scale){
    ctx.clearRect(0,0,w,h);
    for(const f of flakes){
      const x=((f.x+Math.sin(elapsed*.35+f.phase)*.035+elapsed*.007)%1+1)%1*w;
      const y=(f.y+elapsed*f.speed)%1*h;
      const opacity=.35+.45*Math.sin(f.phase+elapsed*.65)**2;
      ctx.fillStyle='rgba(224,241,250,'+opacity+')';
      ctx.beginPath();ctx.arc(x,y,f.radius*scale,0,Math.PI*2);ctx.fill();
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.08,(now-(last||now))/1000);last=now;
    if(room.hidden||document.hidden)return;
    elapsed+=dt;
    drawSnow(snowContext,194,377,.72);
    if(!closeup.hidden)drawSnow(closeContext,innerWidth,innerHeight,1.2);
    magicContext.clearRect(0,0,innerWidth,innerHeight);
    if(elapsed<snowBoostUntil){magicContext.save();magicContext.globalAlpha=Math.min(1,(snowBoostUntil-elapsed)/1.5)*.85;drawSnow(magicContext,innerWidth,innerHeight,1.9);magicContext.restore();}
    lightContext.clearRect(0,0,1280,720);
    lightContext.globalCompositeOperation='screen';
    for(const star of sparkles){
      const flicker=Math.pow(.5+.5*Math.sin(elapsed*1.8+star.phase),5);
      const spread=(star.y-110)*.39;
      if(Math.abs(star.x-430)>spread)continue;
      lightContext.fillStyle='rgba(255,220,148,'+flicker*.65+')';
      lightContext.beginPath();lightContext.arc(star.x,star.y,star.radius,0,Math.PI*2);lightContext.fill();
    }
    for(let i=0;i<12;i++){
      const phase=elapsed*(1.1+i*.025)+i*1.9;
      const x=742+(i%4-1.5)*12+Math.sin(phase*1.8)*4;
      const y=548-((elapsed*(16+i%3*4)+i*19)%75);
      const rad=4+(i%3)*2, glow=lightContext.createRadialGradient(x,y,0,x,y,rad*2.5);
      glow.addColorStop(0,'rgba(255,217,120,.20)');glow.addColorStop(.45,'rgba(255,115,24,.12)');glow.addColorStop(1,'rgba(255,80,0,0)');
      lightContext.fillStyle=glow;lightContext.beginPath();lightContext.arc(x,y,rad*2.5,0,Math.PI*2);lightContext.fill();
    }
    lightContext.globalCompositeOperation='source-over';
  }
  const keepsake=$('#cabin-keepsake');
  $('#cabin-keep-star').addEventListener('click',()=>{
    keepsake.hidden=false;keepsake.classList.remove('arrive');
    void keepsake.offsetWidth;keepsake.classList.add('arrive');
  });
  $('#cabin-keepsake-close').addEventListener('click',()=>{
    keepsake.hidden=true;$('#cabin-keep-star').focus({preventScroll:true});
  });
  $('#cabin-look-around').addEventListener('click',()=>{
    mobileCenter=mobileCenter<650?760:570;resize();
  });
  room.addEventListener('pointerdown',event=>{
    if(!compact()||event.target.closest('button,input')||event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,center:mobileCenter};
    room.setPointerCapture(event.pointerId);
  });
  room.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const scale=Math.max(innerWidth/1280,innerHeight/720);
    mobileCenter=Math.max(420,Math.min(960,drag.center-(event.clientX-drag.x)/scale));
    resize();
  });
  room.addEventListener('pointerup',()=>drag=null);
  room.addEventListener('lostpointercapture',()=>drag=null);
  function showWindow(show){
    closeup.hidden=!show;
    if(show)$('#back-cabin').focus();else $('#look-window').focus();
  }
  $('#look-window').onclick=$('#cabin-window-hotspot').onclick=()=>showWindow(true);
  $('#back-cabin').onclick=()=>showWindow(false);
  let fireSource=null,fireAudio=null;
  function stopFire(){if(fireSource){try{fireSource.stop()}catch{} fireSource=null}}
  function startFire(){if(fireSource)return;try{fireAudio=fireAudio||new (window.AudioContext||window.webkitAudioContext)();fireAudio.resume();const buffer=fireAudio.createBuffer(1,fireAudio.sampleRate*3,fireAudio.sampleRate),samples=buffer.getChannelData(0);let prev=0;for(let i=0;i<samples.length;i++){prev=(prev+Math.random()*.12-.06)/1.02;samples[i]=prev*.3+(Math.random()>.9996?Math.random()*.5:0)}const src=fireAudio.createBufferSource(),gain=fireAudio.createGain(),filter=fireAudio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=700;src.buffer=buffer;src.loop=true;gain.gain.value=.16;src.connect(filter).connect(fireAudio.destination);src.start();fireSource=src}catch(e){console.warn('壁炉声音不可用',e)}}
  new MutationObserver(()=>{if(room.hidden||fireplace.hidden)stopFire()}).observe(room,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFire()});
  function showFireplace(show){fireplace.hidden=!show;if(show)startFire();else stopFire();if(show)$('#back-from-fireplace').focus({preventScroll:true});else $('#look-fireplace').focus({preventScroll:true});}
  $('#look-fireplace').onclick=()=>showFireplace(true);
  $('#back-from-fireplace').onclick=()=>showFireplace(false);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!closeup.hidden)showWindow(false);
    else if(event.key==='Escape'&&!fireplace.hidden)showFireplace(false);
    else if(event.key==='Escape'&&!keepsake.hidden){keepsake.hidden=true;$('#cabin-keep-star').focus({preventScroll:true});}
  });
  requestAnimationFrame(frame);
})();
