(() => {
  'use strict';
  const $=s=>document.querySelector(s), sky=$('#stargazing'), canvas=$('#sky-motion'), ctx=canvas.getContext('2d');
  const stars=[...document.querySelectorAll('[data-star]')], found=new Set();
  const messages=[
    ['冬夜星光','愿所有微小的愿望，都能被星光温柔接住。','May every small wish be gently caught by the stars.'],
    ['山河与灯火','山河沉静，灯火温暖；漫长的冬夜，也有自己的光。','The mountains and rivers are still, the lights are warm; even the longest winter night holds its own light.'],
    ['千山一霁','千山一霁，晓梦同雪，半日蜉蝣，花期同梦。\n山见水长，水见山长。','A thousand mountains clear after snow; dawn dreams share the snow.\nA mayfly\'s half-day, a blossom sharing a dream.\nMountains behold the enduring waters; waters behold the enduring mountains.'],
    ['银河的约定','当一颗星划过夜空，把烦恼留在身后，把新的期待带向远方。','As a star crosses the night sky, leave your worries behind and carry new hopes toward the distance.']
  ];
  let w=0,h=0,ratio=1,then=0,elapsed=0,meteor=-9,flightTimer,skyOpened=0,skyAuto=true,trailTarget=0,trailMix=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const dots=Array.from({length:300},()=>({x:Math.random(),y:Math.random()*.82,r:.25+Math.pow(Math.random(),3)*1.5,phase:Math.random()*6.3}));
  const dust=Array.from({length:0},()=>{
    const x=Math.random(), spread=(Math.random()+Math.random()+Math.random()-1.5)*.17;
    return {x,y:.67-x*.50+spread,r:.2+Math.pow(Math.random(),3)*1.25,phase:Math.random()*6.3,blue:Math.random()>.28};
  });
  const flashes=[];
  const arcs=Array.from({length:190},()=>({r:.025+Math.random()*.85,a:Math.random()*Math.PI*2,len:.09+Math.random()*.30,phase:Math.random()*6.3,alpha:.22+Math.random()*.56}));
  const meteors=[{start:1.0,x:.82,y:.08,vx:-.24,vy:.18,length:.16},
                 {start:3.4,x:.58,y:.02,vx:-.19,vy:.20,length:.10},
                 {start:7.8,x:.95,y:.23,vx:-.28,vy:.16,length:.19}];
  $('.sky-background').style.backgroundImage=`linear-gradient(90deg,rgba(2,9,20,.60),transparent 60%),linear-gradient(0deg,rgba(3,10,19,.8),transparent 45%),url("${GardenAssets?.starSky||'assets/star-sky.webp'}")`;
  function resize(){w=innerWidth;h=innerHeight;ratio=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0)}
  addEventListener('resize',resize);resize();
  function point(el){const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
  function draw(now){requestAnimationFrame(draw);const dt=Math.min(.08,(now-(then||now))/1000);then=now;if(sky.hidden||document.hidden)return;elapsed+=dt;ctx.clearRect(0,0,w,h);
    if(skyAuto&&!reduced.matches){const phase=(elapsed-skyOpened)%30;trailTarget=phase>=12&&phase<23?1:0}
    trailMix+=(trailTarget-trailMix)*(1-Math.exp(-dt*.8));
    $('#sky-trails').setAttribute('aria-pressed',String(trailTarget===1));
    $('#sky-trails').textContent=trailTarget?'返回银河':'星轨模式';
    ctx.save();ctx.globalCompositeOperation='screen';
    const haze=ctx.createLinearGradient(0,h*.15,w,h*.85);haze.addColorStop(0,'rgba(62,94,205,0)');haze.addColorStop(.42,'rgba(73,119,218,.07)');haze.addColorStop(.55,'rgba(169,105,220,.035)');haze.addColorStop(.7,'rgba(66,174,215,.06)');haze.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);ctx.restore();
    for(const d of dots){const a=(.08+(.5+.5*Math.sin((reduced.matches?0:elapsed*.9)+d.phase))*.38)*(1-.55*trailMix);ctx.fillStyle=`rgba(218,239,255,${a})`;ctx.beginPath();ctx.arc(d.x*w,d.y*h,d.r,0,Math.PI*2);ctx.fill()}
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const d of dust){if(d.y<0||d.y>.78)continue;const a=.06+(.5+.5*Math.sin((reduced.matches?0:elapsed*.65)+d.phase))*.30;ctx.fillStyle=d.blue?`rgba(164,206,255,${a})`:`rgba(224,190,255,${a})`;ctx.beginPath();ctx.arc(d.x*w,d.y*h,d.r,0,Math.PI*2);ctx.fill()}
    if(trailMix>.005){
      const cx=w*.56,cy=h*.30,span=Math.hypot(w,h)*.66;
      for(const s of arcs){const radius=s.r*span,angle=s.a+(reduced.matches?0:elapsed*.016);ctx.strokeStyle=`rgba(204,227,255,${trailMix*s.alpha*.45})`;ctx.lineWidth=.8+Math.sin(s.phase)*.2;ctx.beginPath();ctx.arc(cx,cy,radius,angle,angle+s.len);ctx.stroke()}
    }
    for(const f of flashes){const age=elapsed-f.start;if(age>1.5)continue;const radius=(12+age*55)*Math.min(w,h)/720;ctx.strokeStyle=`rgba(210,235,255,${(1-age/1.5)*.6})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(f.x,f.y,radius,0,Math.PI*2);ctx.stroke()}
    while(flashes.length&&elapsed-flashes[0].start>1.5)flashes.shift();ctx.restore();
    const positions=stars.slice(0,3).map(point);ctx.save();ctx.strokeStyle='rgba(189,224,247,.43)';ctx.lineWidth=1;ctx.setLineDash([3,6]);for(let i=0;i<2;i++)if(found.has(i)&&found.has(i+1)){ctx.beginPath();ctx.moveTo(...positions[i]);ctx.lineTo(...positions[i+1]);ctx.stroke()}ctx.restore();
    if(!reduced.matches){
      const cycle=elapsed%12;
      const drawMeteor=(age,m)=>{if(age<0||age>1.6)return;const fade=Math.sin(Math.PI*age/1.6),x=w*(m.x+m.vx*age),y=h*(m.y+m.vy*age),tx=x-m.vx*w*m.length*4,ty=y-m.vy*h*m.length*4;const g=ctx.createLinearGradient(x,y,tx,ty);g.addColorStop(0,`rgba(255,255,255,${fade*.95})`);g.addColorStop(.18,`rgba(174,218,255,${fade*.65})`);g.addColorStop(1,'rgba(130,185,255,0)');ctx.save();ctx.globalCompositeOperation='screen';ctx.shadowBlur=12;ctx.shadowColor='#b8e2ff';ctx.strokeStyle=g;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke();ctx.restore()};
      for(const m of meteors)drawMeteor(cycle-m.start,m);
      drawMeteor(elapsed-meteor,{x:.76,y:.14,vx:-.24,vy:.19,length:.16});
    }
  }requestAnimationFrame(draw);
  stars.forEach((button,i)=>button.addEventListener('click',()=>{
    const [x,y]=point(button);flashes.push({x,y,start:elapsed});
    found.add(i);button.classList.add('is-lit');button.setAttribute('aria-pressed','true');
    $('#sky-kicker').textContent=messages[i][0];$('#sky-message').textContent=messages[i][1];
    $('#sky-english').textContent=messages[i][2]||'';$('#sky-english').hidden=!messages[i][2];
    const count=[0,1,2].filter(n=>found.has(n)).length;$('#sky-progress').textContent=count===3?'三颗星已点亮，还有一颗悄悄出现了。':`找到的星光 ${count} / 3`;
    if(count===3){stars[3].hidden=false;if(i===3)$('#sky-progress').textContent='愿这份光，陪你很久。'}
  }));
  $('#sky-open').addEventListener('click',()=>{
    if($('#journey-play').getAttribute('aria-pressed')==='true')$('#journey-play').click();
    WinterJourney.playStargazingMusic(true);sky.hidden=false;resize();meteor=elapsed+1;skyOpened=elapsed;skyAuto=false;trailTarget=0;$('#sky-back').focus({preventScroll:true});
  });
  $('#sky-trails').addEventListener('click',()=>{skyAuto=false;trailTarget=trailTarget?0:1;$('#sky-trails').setAttribute('aria-pressed',String(!!trailTarget));$('#sky-trails').textContent=trailTarget?'返回银河':'星轨模式'});
  function close(){sky.hidden=true;WinterJourney.playStargazingMusic(false);$('#sky-open').focus({preventScroll:true})}
  $('#sky-back').addEventListener('click',close);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sky.hidden)close()});
  $('#wish-form').addEventListener('submit',event=>{
    event.preventDefault();const input=$('#wish-input'), label=$('#wish-flight');
    label.textContent=input.value.trim()||'愿你平安喜乐，所愿皆有回响。';label.classList.remove('flying');void label.offsetWidth;label.classList.add('flying');
    clearTimeout(flightTimer);flightTimer=setTimeout(()=>{label.classList.remove('flying');label.textContent=''},6500);meteor=elapsed;input.value='';
  });
})();
