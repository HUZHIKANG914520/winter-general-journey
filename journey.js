(() => {
  'use strict';
  const $=selector=>document.querySelector(selector);
  const page=$('#garden'),world=$('#winter-world'),air=$('#winter-air');
  const treeCanvas=$('#treeView'),backdrop=$('#valley');
  const a=air.getContext('2d');
  const chapters=['flower','tree','fireworks','cabin'];
  const stories={
    flower:['花开的时候','轻点花朵，或在空处引来蓝蝶','愿生命一万次暴雨，一万次蝴蝶陨落，一万次山青崛起。\n愿人生脉络通达，灵魂遍地生花。','Through ten thousand storms, ten thousand falling butterflies, and ten thousand mountains rising green,\nMay the pathways of life run clear, and flowers bloom throughout the soul.','When the Flowers Bloom'],
    tree:['冬夜里的一棵树','拖动旋转视角，点击“星尘聚散”探索树的形态','我的昼间之花，落下它那被遗忘的花瓣。\n在黄昏中，这花成熟为一颗记忆的金果。','My flower of the day dropped its petals, forgotten.\nIn the evening, it ripened into a golden fruit of memory.','A Tree on a Winter Night'],
    fireworks:['夜空中的烟火','轻点夜空，放一场烟花','像转瞬即逝的烟花，只停在绽放一刹那。','Like a fleeting firework, it stays only for the instant of its bloom.','Fireworks in the Night'],
    cabin:['','']
  };
  const duration={flower:34,tree:34,fireworks:30};
  let music=new Audio(),standby=new Audio(),musicFade=null,fadeGeneration=0;
  const scores={
    main:GardenAssets?.music||'assets/flower.mp3',
    tree:GardenAssets?.treeMusic||'assets/tree.mp3',
    stars:GardenAssets?.quietMusic||'assets/quiet-night.mp3',
    fireworks:GardenAssets?.fireMusic||'assets/fireworks.mp3',
    cabin:GardenAssets?.cabinMusic||'assets/cabin-score.m4a',
    gift:GardenAssets?.starMusic||'assets/sky-reference.m4a',
    tribute:null
  };
  // RMS-matched trims apply only to the new recordings; preserved scores keep their original level.
  const scoreGains={main:.79,tree:.39,stars:1.31,fireworks:.54,cabin:1,gift:1,tribute:1};
  let currentScore='main';
  const scorePositions={main:0,tree:0,stars:0,fireworks:0,cabin:0,gift:0,tribute:0};
  music.src=scores.main;
  music.loop=false;music.volume=.58*scoreGains.main;music.scoreGain=scoreGains.main;
  let musicLevel=.58;
  for(const track of [music,standby]){
    track.addEventListener('ended',()=>{
      if(track!==music||musicFade)return;
      track.currentTime=0;
      track.play().catch(()=>$('#sound').setAttribute('aria-pressed','false'));
    });
  }
  backdrop.src=GardenAssets?.valley||'assets/valley.webp';
  const sleighImage=new Image();sleighImage.src=GardenAssets?.sleigh||'assets/sleigh-night.png';
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const fade=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
  let width=innerWidth,height=innerHeight,dpr=1,shore=.74;
  let active='flower',time=0,previous=0,autoplayAt=0,autoplay=false,lastSceneTouch=0;
  let transitionTimer=null,transitionCleanup=null;
  let treeBoot=null,treeError=false,treeStart=-100;
  let look=0,cycle=!reduce,changeAt=8,decor=1,touchAt=-100,touchX=0,touchZ=0;
  let lookWeights=[1,0,0],sleighAt=-100,treeShift=0,treeScatterTarget=0;
  let drag=null,lookYaw=0,lookPitch=0,lookZoom=1,moveYaw=0,movePitch=0,moveZoom=1;
  const camera={zoom:1,yaw:0,pitch:0,scatter:0};
  let selectedFire=0,automatic=true,lastAuto=0,lastFire=-100,showTime=0,queue=[];
  let fired=0,fxContext=null,fxBuffer=null,fxLoading=null,fxEnabled=false,fxPlayCount=0;
  const activeEffects=new Set();
  function stopEffects(){for(const source of activeEffects){try{source.stop()}catch{}}activeEffects.clear()}
  function prepareEffects(){
    try{
      const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return;
      if(!fxContext)fxContext=new AudioContext();
      if(fxContext.state==='suspended')fxContext.resume().catch(()=>{});
      if(!fxLoading){
        const url=GardenAssets?.fireEffect||'assets/firework-burst.mp3';
        fxLoading=fetch(url).then(response=>{if(!response.ok)throw Error('音效读取失败');return response.arrayBuffer()})
          .then(data=>fxContext.decodeAudioData(data)).then(buffer=>{fxBuffer=buffer}).catch(error=>{console.warn('烟花音效未载入',error)});
      }
    }catch(error){console.warn('烟花音效不可用',error)}
  }
  function setEffects(value){
    fxEnabled=!!value;$('#effects').setAttribute('aria-pressed',String(fxEnabled));$('#effects').textContent=fxEnabled?'烟花音效：开':'烟花音效：关';
    if(fxEnabled)prepareEffects();else stopEffects();
  }
  function playFireSound(event){
    if(!fxEnabled)return true;
    if(!fxBuffer||!fxContext){prepareEffects();return showTime-event.when>.5}
    const offset=Math.max(0,showTime-(event.when-.95));if(offset>=fxBuffer.duration)return true;
    try{const source=fxContext.createBufferSource(),gain=fxContext.createGain();source.buffer=fxBuffer;gain.gain.value=.48;
      source.connect(gain).connect(fxContext.destination);activeEffects.add(source);source.onended=()=>activeEffects.delete(source);source.start(0,offset);fxPlayCount++;return true;
    }catch(error){console.warn('烟花音效播放失败',error);return true}
  }

  function resize(){
    width=innerWidth;height=innerHeight;
    dpr=Math.min(devicePixelRatio||1,1.5);
    for(const canvas of [air]){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    a.setTransform(dpr,0,0,dpr,0,0);
    const imgScale=Math.max(width/(backdrop.naturalWidth||16),height/(backdrop.naturalHeight||9));
    const coveredHeight=(backdrop.naturalHeight||9)*imgScale;
    shore=clamp(1-coveredHeight*.203/height,.64,.82);
  }
  backdrop.addEventListener('load',resize);addEventListener('resize',resize);resize();
  function say(s){FlowerGarden.say(s)}
  function stopMusicFade(){
    fadeGeneration++;
    if(musicFade){
      musicFade.out.pause();
      standby=musicFade.out;
      musicFade=null;
    }
  }
  function changeMusic(score,position=0){
    const wasPlaying=!music.paused;
    stopMusicFade();
    if(!wasPlaying){
      music.src=scores[score];
      music.scoreGain=scoreGains[score]??1;
      music.currentTime=position;
      return;
    }
    const outgoing=music,incoming=standby,generation=++fadeGeneration;
    incoming.pause();incoming.src=scores[score];incoming.loop=false;
    incoming.scoreGain=scoreGains[score]??1;
    incoming.currentTime=position;incoming.volume=0;
    music=incoming;
    musicFade={out:outgoing,start:time,duration:1.7};
    incoming.play().catch(()=>{
      if(generation!==fadeGeneration)return;
      outgoing.pause();incoming.pause();standby=outgoing;musicFade=null;
      $('#sound').setAttribute('aria-pressed','false');
      say('音乐未能继续播放，请点音乐重试');
    });
  }
  const scoreForScene=name=>name==='cabin'&&scores.tribute?'tribute':name==='cabin'?'cabin':name==='tree'?'tree':name==='fireworks'?'fireworks':'main';
  function selectScore(nextScore){
    if(currentScore===nextScore)return;
    scorePositions[currentScore]=Number.isFinite(music.currentTime)?music.currentTime:0;
    currentScore=nextScore;changeMusic(currentScore,scorePositions[currentScore]);
  }
  function touch(){lastSceneTouch=time}
  function setAutoplay(value){
    autoplay=value;autoplayAt=time;
    $('#journey-play').setAttribute('aria-pressed',String(value));
    $('#journey-play').textContent=value?'停留':'继续连看';
  }
  function showLook(index,manual){
    look=index;
    for(const button of document.querySelectorAll('[data-tree-look]'))
      button.setAttribute('aria-pressed',String(Number(button.dataset.treeLook)===look));
    if(manual){
      touch();cycle=false;
      $('#auto-tree').setAttribute('aria-pressed','false');
    }
  }
  function scene(name,viaAuto=false){
    if(!chapters.includes(name)||name===active)return;
    if(active==='fireworks')stopEffects();
    active=name;page.dataset.scene=name;
    backdrop.src = name==='fireworks' ? (GardenAssets?.fireworksBackdrop||'assets/fireworks-night.webp') : (GardenAssets?.valley||'assets/valley.webp');
    if(!viaAuto)setAutoplay(false);
    else autoplayAt=time;
    FlowerGarden.setActive(name==='flower');
    if(name==='flower')FlowerGarden.mode('gather');
    $('#view').hidden=name!=='flower';world.hidden=name==='flower'||name==='cabin';
    $('#treeView').hidden=name!=='tree';
    $('.copy').hidden=name==='cabin';
    $('#cabin').hidden=name!=='cabin';
    if(name!=='cabin')$('#cabin-closeup').hidden=true;
    if(name!=='cabin')$('#cabin-fireplace').hidden=true;
    $('#next-chapter').hidden=name==='cabin';
    $('#sleigh-shortcut').hidden=name!=='tree';
    selectScore(scoreForScene(name));
    for(const tag of ['flower','tree','firework'])
      $('.'+tag+'-controls').hidden=name!==(tag==='firework'?'fireworks':tag);
    for(const button of document.querySelectorAll('[data-chapter]')){
      if(button.dataset.chapter===name)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    $('.copy h1').textContent=stories[name][0];$('#scene-title-en').textContent=stories[name][4]||'';$('#hint').textContent=stories[name][1];
    $('#scene-quote').textContent=stories[name][2]||'';$('#scene-quote').hidden=!stories[name][2];
    $('#scene-english').textContent=stories[name][3]||'';$('#scene-english').hidden=!stories[name][3];
    $('#gesture-guide').innerHTML=name==='tree'?'张掌旋转视角 · V 手势聚散<br>张开手掌点亮灯饰 · 握拳关闭灯饰':
      name==='fireworks'?'张掌或 V 手势点燃一簇烟花':
      '张掌移动 · 引蝶并转动视角<br>握拳拢花 · V 手势切换花蝶、粒子与散开';
    if(name!=='fireworks')window.VanGoghFireworks.hide();
    if(name==='tree'){
      treeStart=time;changeAt=time+12;
      if(!treeBoot){
        treeBoot=window.loadWinterTree().then(()=>{
          if(active==='tree')treeStart=time;
        }).catch(error=>{
          console.error(error);treeError=true;say('圣诞树未能载入。');
        });
      }
    }
    if(name==='fireworks'){
      showTime=0;lastAuto=8;lastFire=-100;queue=[];
      addFire(1,.52,.42,{delay:1.2});
      addFire(2,.46,.42,{delay:4.5});
      addFire(0,.54,.42,{delay:7.8});
      addFire(3,.48,.42,{delay:11.1});
    }
    if(name==='cabin')setAutoplay(false);
  }
  function next(viaAuto=false){
    const index=chapters.indexOf(active);
    if(index<chapters.length-1)transition(chapters[index+1],viaAuto);
  }
  function transition(name,viaAuto=false){
    if(!chapters.includes(name)||name===active)return;
    if(transitionTimer){
      if(viaAuto)return;
      clearTimeout(transitionTimer);
    }
    if(transitionCleanup)clearTimeout(transitionCleanup);
    page.classList.remove('is-transitioning','butterfly-crossing');
    FlowerGarden.cancelFlight();
    const flowerToTree=active==='flower'&&name==='tree'&&!reduce;
    if(flowerToTree){
      FlowerGarden.mode('scatter');FlowerGarden.flyToTree();page.classList.add('butterfly-crossing');
      setTimeout(()=>page.classList.remove('butterfly-crossing'),2800);
    }
    const fadeOut=()=>{
      page.classList.remove('is-transitioning');
      void page.offsetWidth;
      page.classList.add('is-transitioning');
      transitionTimer=setTimeout(()=>{
        transitionTimer=null;
        scene(name,viaAuto);
        transitionCleanup=setTimeout(()=>{
          page.classList.remove('is-transitioning');transitionCleanup=null;
        },900);
      },reduce?90:480);
    };
    transitionTimer=setTimeout(fadeOut,flowerToTree?1100:0);
  }
  for(const button of document.querySelectorAll('[data-chapter]'))
    button.onclick=()=>transition(button.dataset.chapter);
  $('#next-chapter').onclick=()=>next();
  $('#journey-play').onclick=()=>setAutoplay(!autoplay);
  $('#explore').onclick=()=>{
    const expanded=page.classList.toggle('simple-view')===false;
    $('#explore').setAttribute('aria-expanded',String(expanded));
    $('#explore').textContent=expanded?'收起操作':'更多操作';
  };
  $('#begin-journey').onclick=()=>{
    $('#welcome').hidden=true;
    setAutoplay(true);
    if($('#welcome-music').checked)$('#sound').click();
    setEffects($('#welcome-effects').checked);
    $('#next-chapter').focus({preventScroll:true});
  };
  $('#volume').oninput=event=>musicLevel=Number(event.target.value)/100;
  $('#sound').onclick=async()=>{
    if(music.paused){
      try{await music.play();$('#sound').setAttribute('aria-pressed','true')}
      catch{say('音乐未能播放，可以再点一次。')}
    }else{music.pause();stopMusicFade();$('#sound').setAttribute('aria-pressed','false')}
  };
  addEventListener('pagehide',()=>{music.pause();stopMusicFade();stopEffects()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopEffects()});
  page.addEventListener('pointerdown',event=>{
    if(!autoplay||event.target.closest('#journey-play,#chapters,#next-chapter,#utility'))return;
    setAutoplay(false);
    say('已停留，点“继续连看”继续旅程');
  });
  for(const button of document.querySelectorAll('[data-tree-look]'))
    button.onclick=()=>showLook(Number(button.dataset.treeLook),true);
  $('#auto-tree').onclick=()=>{
    cycle=!cycle;changeAt=time+7;
    $('#auto-tree').setAttribute('aria-pressed',String(cycle));
  };
  function toggleTreeScatter(){treeScatterTarget=treeScatterTarget>.5?0:1;$('#tree-scatter').setAttribute('aria-pressed',String(!!treeScatterTarget));say(treeScatterTarget?'星尘散开':'星尘聚成树');touch()}
  $('#tree-scatter').onclick=toggleTreeScatter;
  $('#grow-tree').onclick=()=>{treeScatterTarget=0;$('#tree-scatter').setAttribute('aria-pressed','false');treeStart=time+.15;touch()};
  $('#ornaments').onclick=()=>{
    decor=1-decor;$('#ornaments').setAttribute('aria-pressed',String(!!decor));touch();
  };
  $('#sleigh-shortcut').onclick=()=>$('#sleigh').click();
  $('#sleigh').onclick=()=>{
    sleighAt=time;touch();say('圣诞老人的雪橇来了');
  };
  const colors=[[1.25,.41,.72],[.21,.68,1.60],[1.24,.65,.32],[.85,.86,.96]];
  const defaultScale=[3.90,4.20,4.20,4.20];
  function addFire(kind,u,v,options={}){
    const {age=0,delay=0,scale=defaultScale[kind]}=options;
    const x=(u-.5)*8.6*2*width/height/1.8,y=(.5-v)*8.6*2/1.8;
    const fitScale=scale*(width/height<.80?.90:1);
    queue.push({kind,x,y,z:0,u,v,scale:fitScale,tint:colors[kind],when:showTime-age+delay,id:++fired});
    if(queue.length>18)queue.splice(0,queue.length-18);
  }
  for(const button of document.querySelectorAll('[data-fire-kind]'))
    button.onclick=()=>{
      selectedFire=Number(button.dataset.fireKind);
      for(const b of document.querySelectorAll('[data-fire-kind]'))b.setAttribute('aria-pressed',String(b===button));
    };
  function ignite(u=.50,v=.42){
    if(time-lastFire<.22)return;
    lastFire=time;touch();
    addFire(selectedFire,clamp(u,.30,.70),clamp(v,.34,.49),{delay:.73,scale:defaultScale[selectedFire]});
  }
  $('#effects').onclick=()=>setEffects(!fxEnabled);
  $('#ignite').onclick=()=>ignite();
  $('#fire-sequence').onclick=()=>{
    automatic=!automatic;
    $('#fire-sequence').setAttribute('aria-pressed',String(automatic));
    lastAuto=showTime;
    if(automatic)ignite();else queue=queue.filter(event=>event.when<=showTime);
  };
  world.addEventListener('pointerdown',event=>{
    if(event.button!==0||drag)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw:moveYaw,pitch:movePitch,moved:false};
    world.setPointerCapture(event.pointerId);
  });
  world.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(Math.hypot(dx,dy)>6)drag.moved=true;
    if(drag.moved&&active==='tree'){
      moveYaw=clamp(drag.yaw-dx*.005,-.93,.93);
      movePitch=clamp(drag.pitch+dy*.003,-.17,.23);
      cycle=false;$('#auto-tree').setAttribute('aria-pressed','false');
      touch();
    }
  });
  world.addEventListener('pointerup',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    if(!drag.moved){
      if(active==='fireworks')ignite(event.clientX/width,event.clientY/height);
      if(active==='tree'){
        touchX=(event.clientX/width-.58)*9;
        touchZ=(event.clientY/height-shore)*9;touchAt=time;touch();
        if(event.clientY/height<.30&&event.clientX/width>.42)sleighAt=time;
      }
    }
    drag=null;
  });
  world.addEventListener('lostpointercapture',()=>drag=null);
  world.addEventListener('wheel',event=>{
    if(active!=='tree'&&active!=='fireworks')return;
    event.preventDefault();touch();
    if(active==='tree')moveZoom=clamp(moveZoom-event.deltaY*.0006,.86,1.28);
    else camera.zoom=clamp(camera.zoom-event.deltaY*.00048,.82,1.21);
  },{passive:false});

  const snow=Array.from({length:340},(_,i)=>({
    u:Math.random(),v:Math.random(),s:Math.random(),phase:Math.random()*6.283,i
  }));
  function snowfall(t,strength){
    a.save();a.globalCompositeOperation='screen';
    for(const f of snow){
      const x=(f.u+(Math.sin(t*.18+f.phase)*(.015+f.s*.028)+t*.0025)+10)%1*width;
      const y=(f.v+t*(.006+f.s*f.s*.032))%1*height;
      const size=.43+Math.pow(f.s,3)*3.35;
      const opacity=strength*(.23+.41*f.s)*(.7+.3*Math.sin(t*.85+f.phase));
      a.fillStyle='rgba(204,231,249,'+opacity+')';
      a.beginPath();a.ellipse(x,y,size*.79,size,0,0,Math.PI*2);a.fill();
    }
    a.restore();
  }
  function drawSleigh(age){
    if(age<0||age>8.7||!sleighImage.complete||!sleighImage.naturalWidth)return;
    const u=age/8.7,groupWidth=clamp(width*.36,240,480);
    const groupHeight=groupWidth*sleighImage.naturalHeight/sleighImage.naturalWidth;
    const portrait=width/height<.95;
    const skyY=height*(portrait?(.34-.045*Math.sin(u*Math.PI)+u*.015):(.30-.115*Math.sin(u*Math.PI)+u*.015));
    const x=lerp(-groupWidth*.7,width+groupWidth*.7,u),vis=fade(0,.10,u)*(1-fade(.89,1,u));
    a.save();a.globalCompositeOperation='lighter';
    for(let i=0;i<205;i++){
      const j=i/205,trail=j*(195+width*.12),spark=(Math.sin(i*285.3)*.5+.5);
      const xx=x-groupWidth*.37-trail,yy=skyY+groupHeight*.18+Math.sin(j*12+i*1.25)*j*22+j*j*34;
      a.fillStyle='rgba(246,208,147,'+(1-j)*vis*(.14+spark*.28)+')';
      a.beginPath();a.arc(xx,yy,.46+spark*.97,0,Math.PI*2);a.fill();
    }
    a.restore();a.save();a.translate(x,skyY);a.rotate(-.05+Math.cos(u*Math.PI*2)*.035);
    a.globalAlpha=vis;a.shadowColor='rgba(244,195,118,.65)';a.shadowBlur=16;
    a.translate(-groupWidth*.5,-groupHeight*.53);
    a.scale(groupWidth/sleighImage.naturalWidth,groupHeight/sleighImage.naturalHeight);
    // Keep Santa and his sleigh from the original artwork; the deer are separate animated 3D figures.
    if(window.ReindeerAnimation?.ready){
      a.drawImage(sleighImage,0,0,785,700,0,0,785,700);
      const deerSize=590;
      // The harness points follow the body in each animated sprite; draw the ropes behind it.
      const harnesses=Array.from({length:3},(_,i)=>({x:740+i*420+370,y:155-i*50+280}));
      const links=[{x:630,y:352},...harnesses];
      a.save();a.lineCap='round';a.lineJoin='round';a.shadowBlur=0;
      for(let i=0;i<links.length-1;i++){
        const from=links[i],to=links[i+1],sag=20+3*Math.sin(age*2+i);
        a.beginPath();a.moveTo(from.x,from.y);
        a.quadraticCurveTo((from.x+to.x)/2,(from.y+to.y)/2+sag,to.x,to.y);
        a.strokeStyle='#5d3827';a.lineWidth=7;a.stroke();
        a.strokeStyle='#d8aa73';a.lineWidth=2.5;a.stroke();
      }
      a.restore();
      for(let i=0;i<3;i++)window.ReindeerAnimation.draw(a,740+i*420,155-i*50,deerSize,age,i*.10);
    }else a.drawImage(sleighImage,0,0);
    a.restore();
  }
  // A restrained moving star field around the tree, inspired by reference 16.
  const treeStars=Array.from({length:165},(_,i)=>{
    const hash=n=>{const v=Math.sin(n*127.1+97.3)*43758.5453;return v-Math.floor(v)};
    return {x:hash(i*3+1),y:hash(i*7+4)*.73,size:.35+hash(i*11+9)*1.05,phase:hash(i*17+3)*6.28,bright:i%19===0};
  });
  // Reference 16: a luminous spiral at the tree's foot, opening into scattered stardust.
  const treeDust=Array.from({length:1600},(_,i)=>{
    const hash=n=>{const v=Math.sin(n*127.1+91.7)*43758.5453;return v-Math.floor(v)};
    return {x:hash(i*3+1),y:hash(i*7+4),r:hash(i*11+9),p:hash(i*17+3)*6.283};
  });
  function treeParticleAtmosphere(t,scatter){
    a.save();a.globalCompositeOperation='screen';
    const cx=width*(width/height<.95?.5:.54),cy=height*(shore-.005),span=Math.min(width*.38,height*.65);
    for(let i=0;i<treeDust.length;i++){
      const d=treeDust[i],angle=d.p+t*.12+d.r*5.5,r=span*(.18+d.r*.82);
      const orbitX=cx+Math.cos(angle)*r,orbitY=cy+Math.sin(angle)*r*.23;
      const sx=(d.x+.025*Math.sin(t*.16+d.p)+1)%1*width,sy=(d.y+.016*Math.cos(t*.12+d.p)+1)%1*height;
      const x=lerp(orbitX,sx,scatter),y=lerp(orbitY,sy,scatter);
      const pulse=.42+.58*Math.pow(.5+.5*Math.sin(t*1.2+d.p),2),alpha=pulse*(.10+.38*scatter)*(1-d.r*.25);
      a.fillStyle=i%5===0?`rgba(255,224,178,${alpha})`:`rgba(189,224,255,${alpha})`;
      a.fillRect(x,y,.7+d.r*1.5,.7+d.r*1.5);
    }a.restore();
  }
  function drawTreeStars(t){
    a.save();a.globalCompositeOperation='screen';
    for(const star of treeStars){
      const x=star.x*width,y=star.y*height,twinkle=.35+.65*Math.pow(.5+.5*Math.sin(t*(star.bright?1.7:.7)+star.phase),3);
      a.fillStyle=`rgba(203,229,255,${twinkle*(star.bright?.75:.42)})`;
      a.beginPath();a.arc(x,y,star.size,0,Math.PI*2);a.fill();
      if(star.bright&&twinkle>.65){
        const halo=a.createRadialGradient(x,y,0,x,y,star.size*8);halo.addColorStop(0,`rgba(190,225,255,${twinkle*.32})`);halo.addColorStop(1,'rgba(132,186,255,0)');
        a.fillStyle=halo;a.beginPath();a.arc(x,y,star.size*8,0,Math.PI*2);a.fill();
        a.strokeStyle=`rgba(221,241,255,${twinkle*.5})`;a.lineWidth=.6;a.beginPath();a.moveTo(x-star.size*4,y);a.lineTo(x+star.size*4,y);a.moveTo(x,y-star.size*4);a.lineTo(x,y+star.size*4);a.stroke();
      }
    }
    a.restore();
  }
  function shootingStar(t){
    if(reduce)return;
    const age=(t+3)%11;if(age>1.6)return;
    const u=age/1.6,x=width*(.83-u*.35),y=height*(.12+u*.13),fadeOut=Math.sin(Math.PI*u);
    a.save();a.globalCompositeOperation='screen';a.globalAlpha=fadeOut*.8;
    const trail=a.createLinearGradient(x,y,x+width*.12,y-height*.045);
    trail.addColorStop(0,'rgba(247,253,255,.95)');trail.addColorStop(1,'rgba(161,207,249,0)');
    a.strokeStyle=trail;a.lineWidth=1.7;a.beginPath();a.moveTo(x,y);a.lineTo(x+width*.12,y-height*.045);a.stroke();a.restore();
  }
  function ripple(age,x,z,t){
    if(age<0||age>2.15)return;
    const px=(.58+x/9)*width,py=(shore+z/9)*height;
    a.save();a.globalCompositeOperation='screen';
    a.strokeStyle='rgba(179,223,255,'+(.5*Math.exp(-age*1.55))+')';a.lineWidth=1.2;
    for(let i=0;i<3;i++){
      a.beginPath();a.ellipse(px,py,8+age*(45+i*12),3+age*(12+i*5),0,0,Math.PI*2);a.stroke();
    }
    a.restore();
  }
  function rockets(){
    a.save();a.globalCompositeOperation='lighter';
    for(const e of queue){
      const age=showTime-e.when;
      if(age<-.8||age>.15)continue;
      const reach=fade(-.80,.04,age);
      for(let i=0;i<56;i++){
        const f=clamp(reach-i*.009),xx=e.u*width+Math.sin(i*2+e.id)*i*.035;
        const yy=lerp(shore*height,e.v*height,f);
        const opacity=fade(-.80,-.66,age)*(1-fade(0,.15,age))*(1-i/56);
        a.fillStyle='rgba(255,222,174,'+opacity+')';a.beginPath();a.arc(xx,yy,1.3,0,Math.PI*2);a.fill();
      }
    }
    a.restore();
  }
  function blossomEmbers(){
    a.save();
    a.globalCompositeOperation='screen';
    for(const fire of queue){
      if(fire.kind!==2)continue;
      const age=showTime-fire.when;
      if(age<.5||age>6.5)continue;
      const outward=1-Math.exp(-(age-.5)*.52);
      const life=fade(.5,1.4,age)*(1-fade(3.7,6.5,age));
      const span=Math.min(width,height)*.24*(fire.scale/3.13);
      for(let i=0;i<180;i++){
        const rand=n=>{const x=Math.sin((i+fire.id*17)*n)*43758.5453;return x-Math.floor(x)};
        const angle=rand(17.23)*Math.PI*2,radius=Math.sqrt(rand(71.41))*span*outward;
        const x=fire.u*width+Math.cos(angle)*radius;
        const y=fire.v*height+Math.sin(angle)*radius*.78+age*age*(.75+rand(19.34));
        const size=(.8+Math.pow(rand(91.19),3)*6.4)*(1+outward*.16);
        const alpha=life*(.16+rand(21.29)*.35);
        a.fillStyle=i%4===0?'rgba(255,198,144,'+alpha+')':'rgba(255,239,211,'+alpha+')';
        a.beginPath();a.arc(x,y,size,0,Math.PI*2);a.fill();
        if(size>4){
          a.strokeStyle='rgba(255,231,207,'+(alpha*.3)+')';
          a.lineWidth=.8;a.stroke();
        }
      }
    }
    a.restore();
  }
  function update(timestamp){
    requestAnimationFrame(update);
    if(document.hidden){previous=timestamp;return}
    const dt=Math.min(.85,Math.max(0,(timestamp-(previous||timestamp))/1000));
    previous=timestamp;time+=dt;
    const volumeTarget=musicLevel*(transitionTimer?.68:1);
    if(musicFade){
      const progress=clamp((time-musicFade.start)/musicFade.duration);
      music.volume=clamp(volumeTarget*(music.scoreGain??1)*Math.sin(progress*Math.PI/2));
      musicFade.out.volume=clamp(volumeTarget*(musicFade.out.scoreGain??1)*Math.cos(progress*Math.PI/2));
      if(progress>=1){musicFade.out.pause();standby=musicFade.out;musicFade=null}
    }else music.volume=clamp(lerp(music.volume,volumeTarget*(music.scoreGain??1),1-Math.exp(-dt*3.0)));
    if(!music.paused&&!musicFade&&Number.isFinite(music.duration)&&music.duration>4&&
       music.duration-music.currentTime<1.7)changeMusic(currentScore,0);
    if(autoplay&&duration[active]&&time-autoplayAt>=duration[active])next(true);
    if(active==='flower')return;
    a.clearRect(0,0,width,height);
    if(active==='tree'){
      if(cycle&&time>=changeAt&&time-lastSceneTouch>3){
        showLook((look+1)%3,false);changeAt=time+8;
      }
      const soften=1-Math.exp(-dt*4);
      lookWeights=lookWeights.map((v,i)=>lerp(v,i===look?1:0,soften*.55));
      lookYaw=lerp(lookYaw,moveYaw,soften);lookPitch=lerp(lookPitch,movePitch,soften);
      lookZoom=lerp(lookZoom,moveZoom,soften);treeShift=lerp(treeShift,treeScatterTarget,soften*.45);
      if(window.treeReady&&!treeError){
        const elapsed=Math.max(0,time-treeStart);
        window.setInteraction({
          weights:[1,0,0,0],scatter:treeShift,zoom:lookZoom,yaw:lookYaw,pitch:lookPitch,
          freeCamera:true,radius:11.65,center:[-.63,.24,0],portraitCenterY:.12,shore,
          look:lookWeights,decor,touch:[touchX,touchZ,time-touchAt,1]
        });
        window.renderWinterTree(elapsed,time*.60);
      }
      if(!reduce)snowfall(time,.88);
      ripple(time-touchAt,touchX,touchZ,time);
      treeParticleAtmosphere(time,treeShift);drawTreeStars(time);drawSleigh(time-sleighAt);shootingStar(time);
    }else if(active==='fireworks'){
      showTime+=dt;
      queue=queue.filter(e=>showTime-e.when<8.9);
      for(const event of queue)if(!event.sounded&&showTime>=event.when-.95)event.sounded=playFireSound(event);
      if(automatic&&showTime-lastAuto>10){
        const order=[0,2,1,3],kind=order[Math.floor(showTime/8.0)%4];
        lastAuto=showTime;
        addFire(kind,.48+.04*Math.sin(showTime*.39),.42,{delay:.8});
        addFire((kind+1)%4,.46+.06*(Math.sin(showTime*.57)>.1),.42,{delay:4.1});
        addFire((kind+2)%4,.48+.05*(Math.sin(showTime*.41)<0),.42,{delay:7.4});
      }
      window.VanGoghFireworks.draw(null,width,height,showTime);
      rockets();blossomEmbers();if(!reduce)snowfall(time,.20);
    }else if(!reduce)snowfall(time,.43);
  }
  window.WinterShow={
    camera,
    get shore(){return shore},
    visible(t){return queue.map(e=>({...e,age:t-e.when})).filter(e=>e.age>=0&&e.age<8.9).slice(-5)},
    get ages(){
      const blue=queue.findLast(e=>e.kind===1&&e.when<=showTime);
      const red=queue.findLast(e=>e.kind!==1&&e.when<=showTime);
      return [red?showTime-red.when:-10,blue?showTime-blue.when:-10];
    }
  };
  window.WinterJourney={
    scene,
    playStargazingMusic(open){selectScore(open?'stars':scoreForScene(active))},
    playStarGiftMusic(open){selectScore(open?'gift':scoreForScene(active))},
    pauseForInteraction(){if(autoplay)setAutoplay(false)},
    setTributeMusic(url){
      const wasTribute=currentScore==='tribute';
      scores.tribute=url;scorePositions.tribute=0;
      if(active==='cabin'){
        const desired=scoreForScene(active);
        if(currentScore!==desired||wasTribute){currentScore=desired;changeMusic(desired,0)}
      }
    },
    gesturePose(points,name){
      if(active==='flower'&&name==='open'&&points?.[9]){FlowerGarden.gesturePose(points);return true}
      if(active!=='tree'||!points?.[9])return false;
      if(name!=='open')return true;
      const target=clamp((.5-points[9].x)*1.85,-.85,.85);
      if(Math.abs(target-moveYaw)>.055){if(autoplay)setAutoplay(false);moveYaw=moveYaw*.76+target*.24;cycle=false;$('#auto-tree').setAttribute('aria-pressed','false');touch()}
      return true;
    },
    gesture(name){
      if(active==='tree'){
        if(name==='victory')toggleTreeScatter();
        else if(name==='open'){decor=1;$('#ornaments').setAttribute('aria-pressed','true')}
        else if(name==='closed'){decor=0;$('#ornaments').setAttribute('aria-pressed','false')}
        return true;
      }
      if(active==='fireworks'){
        if(name==='open'||name==='victory')ignite();
        return true;
      }
      return active==='cabin';
    },
    diagnostics:()=>({active,time,autoplay,autoplayElapsed:time-autoplayAt,transitioning:!!transitionTimer,look,lookWeights:[...lookWeights],cycle,decor,shore,
      treeScatter:treeShift,sleigh:time-sleighAt>=0&&time-sleighAt<8.7,sleighProgress:(time-sleighAt)/8.7,sleighAssetReady:sleighImage.complete&&sleighImage.naturalWidth>0,reindeerReady:!!window.ReindeerAnimation?.ready,reindeerError:window.ReindeerAnimation?.error,tree:window.treeReady?window.sceneDiagnostics():null,
      fired,fireShowTime:showTime,fireQueue:queue.length,effectsEnabled:fxEnabled,effectsReady:!!fxBuffer,effectsState:fxContext?.state||'unavailable',effectPlays:fxPlayCount,fireworks:window.VanGoghFireworks.status,
      music:!music.paused,score:currentScore,audioTime:music.currentTime})
  };
  requestAnimationFrame(update);
})();
