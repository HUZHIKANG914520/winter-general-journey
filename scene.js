(() => {
  const T=WinterTHREE, A=GardenArt, P=GardenParts;
  const $=selector=>document.querySelector(selector);
  const {clamp,smooth}=P;
  const view=$('#view'),clock={value:0},pixel={value:1};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(35,1,.1,45);
  let renderer,flower,companions=[],bouquet,flies=[],target,postScene,postCamera,post,trail,scatterField,frame=0,last=0,yaw=0,pitch=0,zoom=1,started=false,hit=null;
  let flightCleanup=null;
  let randomSeed=63495;
  const random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296};
  const state={
    open:1,openTo:1,particle:.16,particleTo:.16,formed:1,formTo:1,
    wing:0,wingTo:0,swarm:true,yawTo:0,pitchTo:0,zoomTo:1,gatherAt:-1,
    mode:'particle',autoMorph:true,autoStart:null,autoStep:-1,attract:null,attractAt:-100,attractStart:-100,paused:false,active:true
  };
  const onMobile=()=>innerWidth/innerHeight<.95;
  const pointer=new T.Vector2(),ray=new T.Raycaster(),focus=new T.Vector3(),screen=new T.Vector3();
  const flowerCenter=new T.Vector3(),cameraTarget=new T.Vector3();
  const hitPlane=new T.Plane(new T.Vector3(0,0,1),-.55);

  function setup(gardenTexture){
    renderer=new T.WebGLRenderer({canvas:view,antialias:false,powerPreference:'high-performance'});
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.NoToneMapping;
    const useHDR=renderer.extensions.has('EXT_color_buffer_float');
    target=new T.WebGLRenderTarget(1,1,{type:useHDR?T.HalfFloatType:T.UnsignedByteType,samples:0});
    target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
    A.lighting(renderer,scene);A.atmosphere(scene,clock,pixel,random,gardenTexture);
    A.butterflyLight(scene,clock,pixel,random);
    postScene=new T.Scene();postCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    post=new T.ShaderMaterial({
      uniforms:{source:{value:target.texture},depth:{value:target.depthTexture},texel:{value:new T.Vector2()}},
      depthWrite:false,depthTest:false,toneMapped:false,
      vertexShader:'varying vec2 vScreen;void main(){vScreen=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        varying vec2 vScreen;uniform sampler2D source,depth;uniform vec2 texel;
        vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
        void main(){
          vec3 c=texture2D(source,vScreen).rgb, halo=vec3(0.);
          for(int i=0;i<8;i++){
            float a=float(i)*.78539816;vec2 direction=vec2(cos(a),sin(a))*texel;
            halo+=max(vec3(0.),texture2D(source,vScreen+direction*4.0).rgb-.72)*.024;
            halo+=max(vec3(0.),texture2D(source,vScreen+direction*13.0).rgb-.80)*.012;
          }
          float d=texture2D(depth,vScreen).x;
          float dx=abs(d-texture2D(depth,vScreen+vec2(texel.x*1.5,0.)).x);
          float dy=abs(d-texture2D(depth,vScreen+vec2(0.,texel.y*1.5)).x);
          float edge=smoothstep(.000025,.0006,max(dx,dy))*step(d,.9999);
          float inner=step(d,.9999);
          c+=inner*vec3(.002,.010,.018)+edge*vec3(.017,.070,.11);
          c=film(c+halo);
          c*=1.-.29*smoothstep(.27,.71,length(vScreen-.5));
          float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
          gl_FragColor=vec4(pow(c,vec3(1./2.2))+grain/290.,1.);
        }`
    });
    postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),post));
    resize();
  }
  function resize() {
    pixel.value=Math.min(devicePixelRatio||1,1.3,Math.sqrt(2400000/(innerWidth*innerHeight)));
    renderer.setPixelRatio(pixel.value);renderer.setSize(innerWidth,innerHeight,false);
    target.setSize(Math.floor(innerWidth*pixel.value),Math.floor(innerHeight*pixel.value));
    post.uniforms.texel.value.set(1/target.width,1/target.height);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  function makeTrails(){
    const perFly=1280,count=perFly*flies.length, data=new Float32Array(count*3);
    const alpha=new Float32Array(count), color=[], seed=[];
    const offsets=Array.from({length:count},()=>[random(),random()*6.2831853,random()]);
    for(let i=0;i<count;i++){
      const tint=new T.Color(i%17===0?0xf2cf97:i%7===0?0x9b94de:0x6ec4ff);
      color.push(tint.r,tint.g,tint.b);seed.push(random());
    }
    const g=A.geometry([['position',data,3],['color',color,3],['aSeed',seed,1],['aAlpha',alpha,1]]);
    const particles=new T.Points(g,new T.ShaderMaterial({
      uniforms:{uPixel:pixel,uTime:clock},vertexColors:true,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,
      vertexShader:`
        attribute float aAlpha,aSeed;uniform float uPixel,uTime;
        varying vec3 vColor;varying float vAlpha,vSeed;
        void main(){
          vec4 v=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((6.+aSeed*14.)*uPixel/-v.z,.75,5.5);
          vColor=color*(1.12+aSeed*.32);vAlpha=aAlpha;vSeed=aSeed;
        }`,
      fragmentShader:A.glow
    }));
    particles.frustumCulled=false;scene.add(particles);
    const pos=g.attributes.position,opacity=g.attributes.aAlpha;
    for(const a of [pos,opacity])a.setUsage(T.DynamicDrawUsage);
    return {
      update(t){
        flies.forEach((fly,i)=>{
          const tracks=fly.history;
          for(let j=0;j<perFly;j++){
            const k=i*perFly+j,[u,a,s]=offsets[k];
            const h=tracks[Math.min(tracks.length-1,Math.floor(u*tracks.length))];
            if(!h||!fly.group.visible){opacity.setX(k,0);continue}
            const age=t-h.time,r=(.012+age*.080)*s;
            pos.setXYZ(k,h.p.x+Math.cos(a+age)*r,h.p.y+Math.sin(a)*r-age*.095,h.p.z+Math.sin(a+age)*r);
            opacity.setX(k,Math.max(0,1-age/2.5)*(.05+s*.28));
          }
        });
        pos.needsUpdate=true;opacity.needsUpdate=true;
      }
    };
  }
  function makeScatterField(){
    const positions=[],colors=[],seeds=[];
    for(let i=0;i<18000;i++){
      positions.push(random()*2-1,random()*2-1,0);seeds.push(random());
      const c=new T.Color(i%11===0?0xffdaaa:i%5===0?0xd8dbff:0x82d1ff);
      colors.push(c.r,c.g,c.b);
    }
    const opacity={value:0};
    const points=new T.Points(A.geometry([['position',positions,3],['color',colors,3],['aSeed',seeds,1]]),new T.ShaderMaterial({
      uniforms:{uTime:clock,uPixel:pixel,uOpacity:opacity},vertexColors:true,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
      vertexShader:`attribute float aSeed;uniform float uTime,uPixel,uOpacity;varying vec3 vColor;varying float vAlpha,vSeed;
      void main(){vec2 p=position.xy;p.x+=.035*sin(uTime*.30+aSeed*31.);p.y+=.025*cos(uTime*.24+aSeed*79.);
      gl_Position=vec4(p,0.,1.);gl_PointSize=(1.1+pow(aSeed,5.)*4.5)*uPixel;
      vColor=color;vAlpha=uOpacity*(.35+.52*aSeed)*(.68+.32*sin(uTime*1.4+aSeed*91.));vSeed=aSeed;}`,
      fragmentShader:A.glow
    }));
    points.frustumCulled=false;points.renderOrder=20;scene.add(points);return opacity;
  }
  const layout=[
    [1.55,1.15,.75,.78,.54], [-.65,1.20,-.9,1.18,.48],
    [2.8,-.88,-.4,.62,.37], [.38,1.75,-1.8,.88,.42],
    [-1.45,-.85,.65,.50,.36], [2.4,.45,-1.4,.7,.35], [-2.2,.4,-1.6,.65,.38], [1.1,2.0,-2.1,.8,.26]
  ];
  const flightRhythms=[
    {speed:.31,phase:.35,lift:.23,approach:1.00,tilt:-.17},
    {speed:.22,phase:1.83,lift:.33,approach:.65,tilt:.28},
    {speed:.26,phase:3.16,lift:.18,approach:.74,tilt:-.39},
    {speed:.18,phase:4.72,lift:.22,approach:.36,tilt:.41},
    {speed:.25,phase:2.27,lift:.28,approach:.55,tilt:-.24},
    {speed:.28,phase:3.7,lift:.22,approach:.44,tilt:.21}, {speed:.21,phase:5.8,lift:.26,approach:.5,tilt:-.2}, {speed:.24,phase:1.1,lift:.21,approach:.4,tilt:.3}
  ];

  // Composition follows reference 01: a branching cluster with distinct flower angles,
  // dark foliage and pale buds. The flower mesh is based on the existing peony model.
  const flowerLayout=[[-.87,.76,-.40,.39,.78,-.70,.25],[.36,.80,-.68,.36,.92,.12,-.48],[-1.05,-.25,-.25,.34,.88,-.65,.47],[.43,-.43,-.36,.42,1.0,.31,-.34],[1.32,-.78,-.7,.33,1.12,.55,-.52]];
  function createBranchwork(){
    const group=new T.Group(),stemMat=new T.MeshStandardMaterial({color:0x273e43,roughness:.8}),leafMat=new T.MeshStandardMaterial({color:0x203d46,roughness:.65,side:T.DoubleSide});
    const branch=(points,r=.035)=>{const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));group.add(new T.Mesh(new T.TubeGeometry(path,24,r,6,false),stemMat))};
    const root=[1.90,-1.45,-.8];
    branch([root,[1.45,-1.13,-.7],[.35,-.48,-.60],[-.7,.15,-.5],[-1.1,.52,-.5]],.033);
    const ends=[[0,-.26,-.35],...flowerLayout.map(v=>[v[0],v[1]-.3,v[2]-.22])];
    ends.forEach((end,i)=>branch([[1.65,-1.35,-.78],[.8,-.75,-.65],[(end[0]+.8)/2,(end[1]-.75)/2,-.55],end],i? .022:.03));
    const shape=new T.Shape();shape.moveTo(0,0);shape.quadraticCurveTo(.19,.25,0,.70);shape.quadraticCurveTo(-.19,.25,0,0);
    const leafGeometry=new T.ShapeGeometry(shape,14);
    const leaves=[[.9,-.9,-.55,-.95,1.1],[1.42,-1.28,-.45,.7,.9],[.06,-.52,-.35,.9,1.05],[-.5,.05,-.55,-1.0,.84],[1.55,-1.02,-.65,-.9,.78],[.9,-1.25,-.3,1.0,.7],[-.55,-.30,-.6,.8,.65]];
    leaves.forEach(([x,y,z,angle,scale])=>{const m=new T.Mesh(leafGeometry,leafMat);m.position.set(x,y,z);m.rotation.set(.15,.2,angle);m.scale.setScalar(scale);group.add(m)});
    const budMat=new T.MeshStandardMaterial({color:0xa7c4ce,roughness:.48,emissive:0x0c2028});
    const buds=[[1.05,.30,-.6,.16],[-1.45,.36,-.6,.14],[.98,-.4,-.55,.14]];
    buds.forEach(([x,y,z,size])=>{branch([[.65,-.72,-.7],[(x+.65)/2,(y-.72)/2,-.65],[x,y-.1,z]],.018);const b=new T.Mesh(new T.SphereGeometry(1,14,10),budMat);b.scale.set(size*.7,size*1.2,size*.7);b.position.set(x,y,z);b.rotation.z=.5;group.add(b)});
    group.traverse(child=>{if(child.isMesh){child.material.transparent=true;child.material.depthWrite=false;}});
    scene.add(group);return group;
  }

  const desired=new T.Vector3(), previous=new T.Vector3(), nearFlower=new T.Vector3();
  function animateFlies(t,dt){
    const now=t-state.attractAt;
    for(let i=0;i<flies.length;i++){
      const fly=flies[i],[x,y,z,r,w]=layout[i],rhythm=flightRhythms[i];
      const a=t*rhythm.speed+rhythm.phase;
      fly.group.visible=i===0||state.swarm;
      const small=onMobile()?.63:1;
      // A slow, uneven wandering path with small independent corrections in all axes.
      const drift=Math.sin(t*.071+i*1.31),arc=Math.sin(a*.43+i*.77);
      desired.set(x*small+(Math.cos(a)+.27*Math.sin(a*1.61+fly.phase))*r*small+drift*.48*small,
        y+Math.sin(a*1.17)*w+rhythm.lift*Math.cos(t*.43+fly.phase)+arc*.20,
        z+Math.sin(a*.79+fly.phase)*.70+Math.sin(t*.13+i)*.28);
      if(onMobile())desired.y+=.44;
      // Each butterfly approaches a different bloom, hovers briefly, then leaves.
      const period=19+i*2.3, visitPhase=((t+rhythm.phase*4)%period)/period;
      const visit=smooth(.16,.30,visitPhase)*(1-smooth(.48,.67,visitPhase))*rhythm.approach;
      const target=flowerLayout[(i*3)%flowerLayout.length],fx=onMobile()?0:.75,fy=onMobile()?.91:.08;
      nearFlower.set(fx+target[0]*.82+Math.sin(t*1.5+i)*.035,
        fy+target[1]*.82+.24+Math.cos(t*1.25+i)*.025,1.0+target[2]*.16);
      desired.lerp(nearFlower,visit*.80);fly.visit=visit;
      if(state.attract&&now<5){
        const sign=i%2?-1:1, force=.88*smooth(0,.8,t-state.attractStart)*(1-smooth(3.5,5,now));
        focus.set(state.attract.x+sign*(.18+i*.16)+Math.cos(a)*.30,
          state.attract.y+(i-1.7)*.24+Math.sin(a)*.16,state.attract.z-.20+(i%3)*.32);
        desired.lerp(focus,force);
      }
      previous.copy(fly.position);
      if(!frame)fly.position.copy(desired);
      else fly.position.lerp(desired,1-Math.exp(-dt*2.5));
      fly.group.position.copy(fly.position);
      const beat=t*(9.3+i*.72)+fly.phase+.35*Math.sin(t*1.7+fly.phase);
      fly.U.uFold.value=.24+(1-visit*.38)*.68*Math.sin(beat);
      fly.U.uMix.value=state.wing;
      fly.U.uScatter.value=1-state.formed;
      fly.mesh.material.opacity=1-state.wing;
      fly.mesh.visible=state.wing<.995;fly.particles.visible=state.wing>.005;
      const travelX=(fly.position.x-previous.x)/Math.max(dt,.016);
      const travelY=(fly.position.y-previous.y)/Math.max(dt,.016);
      const targetBank=rhythm.tilt+clamp(-travelX*.28,-.36,.36);
      const targetYaw=clamp(-travelX*.5+Math.sin(a*.8+fly.phase)*.24,-.70,.70);
      const easing=1-Math.exp(-dt*3.2);
      fly.group.rotation.x+=(-.22+clamp(travelY*.30,-.23,.23)-fly.group.rotation.x)*easing;
      fly.group.rotation.y+=(targetYaw-fly.group.rotation.y)*easing;
      fly.group.rotation.z+=(targetBank-fly.group.rotation.z)*easing;
      if(dt>0&&fly.group.visible){
        if(!fly.history.length||t-fly.history[0].time>.035)fly.history.unshift({time:t,p:fly.position.clone()});
        while(fly.history.length>66||fly.history.length>1&&t-fly.history.at(-1).time>2.5)fly.history.pop();
      }else if(!fly.group.visible)fly.history.length=0;
    }
  }
  function render(now){
    requestAnimationFrame(render);
    if(document.hidden||!state.active){last=now;return}
    const dt=Math.min(.85,Math.max(0,(now-(last||now))/1000));last=now;
    const motion=state.paused?0:dt*(reduced?.35:1),s=1-Math.exp(-dt*6.3);
    clock.value+=motion;
    const t=clock.value;
    if(state.autoMorph&&$('#welcome').hidden){
      if(state.autoStart===null)state.autoStart=t;
      const phase=(t-state.autoStart)%32;
      const step=phase<7?0:phase<13?1:phase<19?2:phase<25?3:4;
      if(step!==state.autoStep){state.autoStep=step;mode(['particle','particle-forms','scatter','particle-forms','particle'][step]);}
    }
    if(state.gatherAt>=0){
      const age=t-state.gatherAt;
      state.formTo=age<.76?1-smooth(.06,.72,age):smooth(.78,3.15,age);
      if(age>=3.45){state.gatherAt=-1;mode('particle');say('花蝶已聚成')}
    }
    state.open+=(state.openTo-state.open)*s;
    state.particle+=(state.particleTo-state.particle)*s;
    state.formed+=(state.formTo-state.formed)*s;
    state.wing+=(state.wingTo-state.wing)*s;
    if(scatterField)scatterField.value=(1-state.formed)*.90+state.formed*state.particle*.36;
    yaw+=(state.yawTo-yaw)*s;pitch+=(state.pitchTo-pitch)*s;zoom+=(state.zoomTo-zoom)*s;
    const mobile=onMobile();
    flowerCenter.set(mobile?.02:.75,mobile?.91:.08,0);
    flower.group.scale.setScalar(.54);
    const breeze=Math.sin(t*.39)*.048+Math.sin(t*.81)*.014;
    flower.group.position.copy(flowerCenter);flower.group.position.x+=breeze*.4;
    flower.group.position.y+=Math.sin(t*.71)*.018;
    flower.group.rotation.set(.70+.016*Math.sin(t*.59),-.37,-.078+breeze*.6);
    flower.update(state.open,state.particle,state.formed);
    bouquet.position.copy(flowerCenter);bouquet.rotation.z=breeze*.45;bouquet.visible=state.particle<.99;
    bouquet.traverse(child=>{if(child.isMesh)child.material.opacity=1-state.particle});
    companions.forEach((item,i)=>{const [x,y,z,size,rx,ry,rz]=flowerLayout[i];item.position.set(flowerCenter.x+x+breeze*(.7+y*.35),flowerCenter.y+y+Math.sin(t*.55+i)*.018,z);item.rotation.set(rx,ry,rz+breeze*.5+.015*Math.sin(t*.4+i));item.scale.setScalar(size);item.children.forEach((child,n)=>{child.visible=flower.group.children[n]?.visible??true;if(child.morphTargetInfluences)child.morphTargetInfluences[0]=(1-smooth(0,1,state.open))*.32})});
    const radius=(mobile?13.8:8.65)/zoom;
    cameraTarget.set(mobile?0:.06,mobile?.19:.03,0);
    camera.position.set(Math.sin(yaw)*radius,2.92+pitch*radius,Math.cos(yaw)*radius);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();
    animateFlies(t,motion);
    if(motion>0)trail.update(t);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(postScene,postCamera);
    frame++;
    if(!started){started=true;window.ready=true;$('#loading').hidden=true}
  }
  let noticeTimer;
  function say(label){
    $('#notice').textContent=label;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').textContent='',2100);
  }
  function showMode(name){
    state.mode=name;
    for(const id of ['particle','particle-forms','scatter'])$('#'+id).setAttribute('aria-pressed',String(id===name));
    $('#gather').textContent=name==='gather'?'正在聚光…':'再聚一次';
  }
  function mode(name){
    if(!flower)return;
    state.gatherAt=-1;showMode(name);
    if(name==='gather'){
      state.gatherAt=clock.value;
      state.particleTo=1;state.openTo=1;$('#bloom').value=100;
      say('光尘沿着花瓣聚拢');
    } else {state.formTo=name==='scatter'?0:1;state.particleTo=name==='particle'?0:1;setWing(name==='particle'?0:1);}
  }
  function setAutoMorph(value){state.autoMorph=value;state.autoStart=value?clock.value:null;state.autoStep=-1;$('#auto-morph').setAttribute('aria-pressed',String(value));}
  function manualMode(name){setAutoMorph(false);mode(name)}
  function nextMode(){const sequence=['particle','particle-forms','scatter'];manualMode(sequence[(sequence.indexOf(state.mode)+1)%sequence.length]);say(state.mode==='particle'?'花蝶实景':state.mode==='particle-forms'?'粒子聚成花蝶':'花蝶散作满屏星光')}
  function setBloom(value){setAutoMorph(false);state.openTo=clamp(value);$('#bloom').value=Math.round(state.openTo*100)}
  function callButterflies(x,y,announce=true){
    pointer.set(x/innerWidth*2-1,1-y/innerHeight*2);
    ray.setFromCamera(pointer,camera);
    const point=ray.ray.intersectPlane(hitPlane,new T.Vector3());
    if(!point)return;
    point.x=clamp(point.x,-3.3,3.3);point.y=clamp(point.y,-1.35,2.7);
    if(point.distanceTo(flowerCenter)<1.3)point.z=1.45;
    if(!state.attract||clock.value-state.attractAt>=5)state.attractStart=clock.value;
    if(state.attract)state.attract.lerp(point,.38);else state.attract=point;
    state.attractAt=clock.value;if(announce)say('蓝蝶向这里飞来');
  }
  function setSwarm(value){
    state.swarm=value;$('#swarm').setAttribute('aria-pressed',String(value));
    $('#swarm').textContent=value?'蝶群':'单蝶';
  }
  const setWing=value=>{state.wingTo=value;$('#wing').setAttribute('aria-pressed',String(!!value))};
  for(const id of ['particle','particle-forms','scatter','gather'])$('#'+id).addEventListener('click',()=>manualMode(id));
  $('#auto-morph').onclick=()=>{setAutoMorph(!state.autoMorph);say(state.autoMorph?'已开启自动幻化':'已停留当前形态')};
  $('#bloom').addEventListener('input',e=>setBloom(Number(e.target.value)/100));
  $('#wing').onclick=()=>{setAutoMorph(false);setWing(1-state.wingTo)};
  $('#swarm').onclick=()=>setSwarm(!state.swarm);
  $('#reset').onclick=()=>{
    setBloom(1);mode('particle');setWing(0);setSwarm(true);
    state.zoomTo=1;state.yawTo=state.pitchTo=0;state.attract=null;
  };
  view.addEventListener('pointerdown',e=>{
    if(!started||hit||e.button!==0)return;
    hit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:state.yawTo,pitch:state.pitchTo,moved:false};
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove',e=>{
    if(!hit||e.pointerId!==hit.id)return;
    const dx=e.clientX-hit.x,dy=e.clientY-hit.y;
    if(Math.hypot(dx,dy)>6)hit.moved=true;
    if(hit.moved){
      state.yawTo=clamp(hit.yaw-dx*.004,-.62,.62);
      state.pitchTo=clamp(hit.pitch+dy*.003,-.19,.24);
    }
  });
  view.addEventListener('pointerup',e=>{
    if(!hit||e.pointerId!==hit.id)return;
    if(!hit.moved){
      screen.copy(flowerCenter).project(camera);
      const flowerX=(screen.x+1)*innerWidth*.5,flowerY=(1-screen.y)*innerHeight*.5;
      const radius=innerHeight*(onMobile()?.13:.23)*zoom;
      if(Math.hypot(e.clientX-flowerX,(e.clientY-flowerY)*1.25)<radius){
        setBloom(state.openTo>.5?.12:1);
      }else callButterflies(e.clientX,e.clientY);
    }
    hit=null;
  });
  view.addEventListener('lostpointercapture',()=>hit=null);
  view.addEventListener('wheel',e=>{
    if(!started)return;
    e.preventDefault();state.zoomTo=clamp(state.zoomTo-e.deltaY*.00085,.78,1.32);
  },{passive:false});
  window.addEventListener('resize',()=>{if(renderer&&target)resize()});
  function flyToTree(){
    if(flightCleanup)flightCleanup();
    if(!flies.length)return;
    const canvas=document.createElement('canvas');canvas.id='flight-butterfly';canvas.setAttribute('aria-hidden','true');
    $('#garden').append(canvas);
    let flightRenderer,frameId=0,done=false;
    try{
      flightRenderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
      flightRenderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));flightRenderer.setSize(180,180,false);
      flightRenderer.outputColorSpace=T.SRGBColorSpace;
      const lightScene=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.1,20);
      cam.position.set(0,0,3.3);cam.lookAt(0,0,0);
      lightScene.add(new T.HemisphereLight(0xc4ebff,0x354663,1.1));
      const key=new T.DirectionalLight(0xd4efff,2);key.position.set(-2,3,4);lightScene.add(key);
      const fly=flies[0],model=fly.mesh.clone();lightScene.add(model);
      const start=performance.now(),duration=2700;
      const draw=now=>{
        if(done)return;
        const p=clamp((now-start)/duration),ease=p*p*(3-2*p);
        canvas.style.left=(34+45*ease)+'%';canvas.style.top=(52-30*ease-6*Math.sin(p*Math.PI))+'%';
        canvas.style.opacity=String(smooth(0,.10,p)*(1-smooth(.82,1,p)));
        canvas.style.transform=`translate(-50%,-50%) scale(${.65+.40*Math.sin(p*Math.PI)}) rotate(${(-18+35*p)}deg)`;
        model.rotation.set(-.18,.15*Math.sin(p*5),-.1+.2*Math.sin(p*4));
        fly.U.uFold.value=.27+.67*Math.sin(now*.012);
        flightRenderer.render(lightScene,cam);
        if(p<1)frameId=requestAnimationFrame(draw);else flightCleanup();
      };
      flightCleanup=()=>{if(done)return;done=true;cancelAnimationFrame(frameId);flightRenderer.dispose();flightRenderer.forceContextLoss();canvas.remove();flightCleanup=null;};
      frameId=requestAnimationFrame(draw);
    }catch(error){console.warn('蝶群转场未启用',error);flightRenderer?.dispose();canvas.remove();flightCleanup=null}
  }
  window.FlowerGarden={
    mode,nextMode,setBloom,callButterflies,say,flyToTree,
    cancelFlight(){flightCleanup?.()},
    gesturePose(points){if(!points?.[9])return;const hand=points[9];state.yawTo=clamp((.5-hand.x)*.70,-.48,.48);state.pitchTo=clamp((hand.y-.5)*.42,-.19,.24);callButterflies((1-hand.x)*innerWidth,hand.y*innerHeight,false)},
    setActive(active){if(state.active&&!active)target?.dispose();state.active=active},
    diagnostics:()=>({
      ready:started,frame,bloom:state.open,petals:flower?.parts.length,
      petalAngles:flower?.parts.map(part=>part.mesh.quaternion.angleTo(new T.Quaternion())),
      flowerKind:flower?.kind,flowerMorph:flower?.morph,flowerVertices:flower?.vertexCount,
      flowerPoints:flower?.points,formation:state.formed,particleMode:state.particle,mode:state.mode,autoMorph:state.autoMorph,scatterField:scatterField?.value,
      flowers:1+companions.length,butterflies:flies.filter(f=>f.group.visible).length,butterflyParticleMode:state.wing,
      flyPositions:flies.map(f=>f.group.position.toArray()),wingFolds:flies.map(f=>f.U.uFold.value),flowerVisits:flies.map(f=>f.visit||0),attracting:!!state.attract&&clock.value-state.attractAt<5,
      orbit:[yaw,pitch,zoom],sceneVideo:document.querySelectorAll('video:not(#camera)').length,
      width:target?.width,height:target?.height
    })
  };
  async function main(){
    const gardenUrl=window.GardenAssets?.garden||'assets/garden-reference-inspired.webp';
    const gardenTexture=await new T.TextureLoader().loadAsync(gardenUrl);
    gardenTexture.colorSpace=T.NoColorSpace;
    setup(gardenTexture);
    const gltfLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const a=window.GardenAssets;
    const load=(embedded,url)=>embedded
      ?gltfLoader.parseAsync(Uint8Array.from(atob(embedded),ch=>ch.charCodeAt(0)).buffer,'')
      :gltfLoader.loadAsync(url);
    const [rose,morpho]=await Promise.all([
      load(a?.peony,'assets/peony.glb'),
      load(a?.morpho,'assets/morpho-optimized.glb')
    ]);
    flower=P.buildScannedFlower(rose,scene,clock,pixel,random,32000);
    companions=flowerLayout.map(()=>flower.group.clone());companions.forEach(item=>scene.add(item));bouquet=createBranchwork();
    flies=P.buildButterflies(morpho,scene,clock,pixel,random,8);
    trail=makeTrails();scatterField=makeScatterField();
    requestAnimationFrame(render);
  }
  main().catch(error=>{
    console.error(error);window.heroError=String(error.message||error);
    $('#loading').textContent='场景未载入：'+window.heroError;
    $('#loading').classList.add('error');
  });
})();
