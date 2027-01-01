(() => {
  'use strict';
  const page=document.querySelector('#garden'),canvas=document.querySelector('#garden-weather'),ctx=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w=0,h=0,t=0,last=0;
  const hash=n=>{const v=Math.sin(n*127.1+91.73)*43758.5453;return v-Math.floor(v)};
  const stars=Array.from({length:135},(_,i)=>({x:hash(i*7+3),y:hash(i*13+5)*.94,phase:hash(i*11+1)*6.28,r:.3+hash(i*3+7)*.9}));
  const snow=Array.from({length:70},(_,i)=>({x:hash(i*5+31),y:hash(i*9+17),phase:hash(i*3+7)*6.28,speed:.008+hash(i*7+1)*.025,r:.45+hash(i*11+3)*1.05}));
  const petals=Array.from({length:18},(_,i)=>({x:hash(i*19+71),y:hash(i*7+83),phase:hash(i*13+99)*6.28,speed:.008+hash(i*3+15)*.013,size:1.6+hash(i*5+23)*3.0}));
  function resize(){w=innerWidth;h=innerHeight;const d=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0)}
  addEventListener('resize',resize);resize();
  function draw(now){requestAnimationFrame(draw);const dt=Math.min(.1,(now-(last||now))/1000);last=now;
    if(document.hidden||page.dataset.scene!=='flower')return;
    if(!reduced)t+=dt;ctx.clearRect(0,0,w,h);
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const star of stars){const a=.12+.33*Math.pow(.5+.5*Math.sin(t*.9+star.phase),3);ctx.fillStyle=`rgba(186,225,255,${a})`;ctx.beginPath();ctx.arc(star.x*w,star.y*h,star.r,0,Math.PI*2);ctx.fill()}
    for(const f of snow){const x=(((f.x+t*.004+Math.sin(t*.23+f.phase)*.025)%1)+1)%1*w,y=((f.y+t*f.speed)%1)*h;ctx.fillStyle='rgba(219,242,255,.4)';ctx.beginPath();ctx.arc(x,y,f.r,0,Math.PI*2);ctx.fill()}
    for(const f of petals){const x=(((f.x+t*.010+Math.sin(t*.25+f.phase)*.04)%1)+1)%1*w,y=((f.y+t*f.speed)%1)*h;ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(t*.7+f.phase));ctx.fillStyle='rgba(195,221,241,.38)';ctx.beginPath();ctx.ellipse(0,0,f.size*.34,f.size,0,0,Math.PI*2);ctx.fill();ctx.restore()}
    ctx.restore();
  }
  requestAnimationFrame(draw);
})();
