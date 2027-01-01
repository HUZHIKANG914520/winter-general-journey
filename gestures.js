(() => {
  const $=selector=>document.querySelector(selector),panel=$('#hand-panel'),camera=$('#camera');
  const button=$('#enable-camera'),handStatus=$('#hand-status'),app=FlowerGarden;
  let task,loading,stream,request=0,running=false,raf=0,lastFrame=-1,nextCheck=0;
  let candidate='',since=0,confirmed='',lastSeen=0;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const angle=(a,b,c)=>{
    const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z];
    const cross=u.reduce((sum,x,i)=>sum+x*v[i],0);
    return Math.acos(Math.max(-1,Math.min(1,cross/(Math.hypot(...u)*Math.hypot(...v)+1e-8))));
  };
  function classify(points){
    const fingers=[[5,6,8],[9,10,12],[13,14,16],[17,18,20]];
    const extended=fingers.map(([m,p,t])=>angle(points[m],points[p],points[t])>2.47
      &&distance(points[t],points[0])>1.10*distance(points[p],points[0]));
    const count=extended.filter(Boolean).length;
    if(count===4)return 'open';
    if(count<=1)return 'closed';
    if(count===2&&extended[0]&&extended[1])return 'victory';
    return '';
  }
  const bytes=data=>Uint8Array.from(atob(data),code=>code.charCodeAt(0));
  const blob=(data,type)=>URL.createObjectURL(new Blob([bytes(data)],{type}));
  // Keep the local vision module dynamic in both Vite preview and the standalone HTML.
  const importModule=new Function('specifier','return import(specifier)');
  async function load(){
    if(task)return task;
    if(loading)return loading;
    loading=(async()=>{
      const embedded=window.GardenAssets?.hands;
      const paths=embedded?{
        module:blob(embedded.module,'text/javascript'),
        wasmLoaderPath:blob(embedded.loader,'text/javascript'),
        wasmBinaryPath:blob(embedded.wasm,'application/wasm')
      }:{
        module:new URL('vendor/vision_bundle.mjs',location.href).href,
        wasmLoaderPath:new URL('vendor/vision_wasm_internal.js',location.href).href,
        wasmBinaryPath:new URL('vendor/vision_wasm_internal.wasm',location.href).href
      };
      const {HandLandmarker}=await importModule(paths.module);
      const modelAssetBuffer=embedded?bytes(embedded.model):new Uint8Array(await (await fetch('vendor/hand_landmarker.task')).arrayBuffer());
      const options={
        baseOptions:{delegate:'GPU',modelAssetBuffer},runningMode:'VIDEO',numHands:1,
        minHandDetectionConfidence:.6,minHandPresenceConfidence:.57,minTrackingConfidence:.54
      };
      try{task=await HandLandmarker.createFromOptions(paths,options)}
      catch{
        options.baseOptions.delegate='CPU';
        task=await HandLandmarker.createFromOptions(paths,options);
      }
      return task;
    })().catch(error=>{loading=null;throw error});
    return loading;
  }
  function accept(result,now){
    const points=result.landmarks?.[0];
    if(!points){
      if(now-lastSeen>650){candidate=confirmed='';handStatus.textContent='把一只手抬到镜头前。'}
      return;
    }
    lastSeen=now;
    if(!$('#stargazing').hidden){candidate=confirmed='';handStatus.textContent='星空探索请使用触屏或鼠标。';return}
    const next=classify(points);
    if(window.WinterJourney?.gesturePose(points,next)){
      const scene=document.querySelector('#garden').dataset.scene;
      handStatus.textContent=scene==='flower'?'张掌移动 · 引蝶并转动视角':'张掌旋转视角 · V 手势聚散 · 握拳开关灯饰';
    }
    if(next!==candidate){candidate=next;since=now;return}
    if(now-since<190||confirmed===candidate)return;
    confirmed=next;
    if(next)window.WinterJourney?.pauseForInteraction();
    if(window.WinterJourney?.gesture(next)){
      if(next!=='open'||document.querySelector('#garden').dataset.scene!=='tree')handStatus.textContent=next==='victory'?'V 手势 · 已触发':next==='closed'?'握拳 · 已触发':'张掌 · 已触发';
      return;
    }
    if(next==='open'){app.setBloom(1);handStatus.textContent='张掌 · 花开'}
    else if(next==='closed'){app.setBloom(.12);handStatus.textContent='握拳 · 花拢'}
    else if(next==='victory'){
      app.nextMode();handStatus.textContent='V 手势 · 切换花蝶与粒子';
    }else handStatus.textContent='手掌已识别';
  }
  function tick(now){
    if(!running)return;
    if(camera.readyState>=2&&camera.currentTime!==lastFrame&&now>=nextCheck){
      lastFrame=camera.currentTime;
      const started=performance.now();
      try{
        accept(task.detectForVideo(camera,now),now);
        const done=performance.now();
        nextCheck=done+Math.max(115,(done-started)*1.6);
      }
      catch(error){console.error(error);stop();handStatus.textContent='识别已中断，可以重新开启。';return}
    }
    raf=requestAnimationFrame(tick);
  }
  function stop(){
    request++;running=false;cancelAnimationFrame(raf);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;camera.srcObject=null;camera.hidden=true;
    button.textContent='开启摄像头';button.disabled=false;
    candidate=confirmed='';
  }
  async function start(){
    if(running){stop();handStatus.textContent='摄像头已关闭。';return}
    if(!navigator.mediaDevices?.getUserMedia){handStatus.textContent='需在支持本地摄像头的浏览器中打开。';return}
    const current=++request;
    button.disabled=true;
    handStatus.textContent='正在准备摄像头，请允许访问。';
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:'user',width:{ideal:384},height:{ideal:288},frameRate:{ideal:15,max:20}
      }});
      if(current!==request){media.getTracks().forEach(track=>track.stop());return}
      stream=media;camera.srcObject=media;camera.hidden=false;
      await camera.play();
      handStatus.textContent='正在载入本地手势模型。';
      await load();
      if(current!==request)return;
      running=true;lastFrame=-1;nextCheck=0;lastSeen=performance.now();button.textContent='关闭摄像头';
      handStatus.textContent='把一只手抬到镜头前。';requestAnimationFrame(tick);
    }catch(error){
      if(current!==request)return;
      stop();
      handStatus.textContent=error.name==='NotAllowedError'?'摄像头未授权，仍可用鼠标或触屏操作。':
        error.name==='NotFoundError'?'未发现摄像头，仍可用鼠标或触屏操作。':'手势未能启动：'+error.message;
    }finally{if(current===request)button.disabled=false}
  }
  function open(value){
    if(value&&!$('#music-panel').hidden)$('#close-music').click();
    panel.hidden=!value;
    $('#hands').setAttribute('aria-expanded',String(value));
    if(!value){stop();handStatus.textContent='摄像头开启后，在本机识别手势。';$('#hands').focus()}
    else button.focus();
  }
  $('#hands').onclick=()=>open(panel.hidden);
  $('#close-hands').onclick=()=>open(false);
  button.onclick=start;
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&stream){stop();handStatus.textContent='页面离开前台，摄像头已关闭。'}
  });
  window.GardenGestures={classify,accept,get running(){return running}};
})();
