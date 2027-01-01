(()=>{
  const T=window.WinterTHREE;
  let renderer,scene,camera,mixer,action,ready=false,problem='',frames=[],duration=1;
  async function init(){
    try{
      renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(256,256,false);renderer.setClearColor(0x000000,0);renderer.outputColorSpace=T.SRGBColorSpace;
      scene=new T.Scene();camera=new T.OrthographicCamera(-1.75,1.75,1.75,-1.75,.1,30);camera.position.set(-5,2.3,0);camera.lookAt(0,1,0);
      scene.add(new T.HemisphereLight(0xd9ebff,0x73604c,2.3));const light=new T.DirectionalLight(0xffe4bd,2);light.position.set(3,6,4);scene.add(light);
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), data=GardenAssets?.reindeer;
      const gltf=data?await loader.parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,''):await loader.loadAsync('assets/reindeer.glb');
      scene.add(gltf.scene);mixer=new T.AnimationMixer(gltf.scene);const clip=gltf.animations.find(x=>x.name.toLowerCase()==='run');if(!clip)throw Error('missing run animation');action=mixer.clipAction(clip);action.play();duration=clip.duration;for(let i=0;i<16;i++){mixer.setTime(duration*i/16);renderer.render(scene,camera);const frame=document.createElement('canvas');frame.width=256;frame.height=256;frame.getContext('2d').drawImage(renderer.domElement,0,0);frames.push(frame)}renderer.dispose();ready=true;
    }catch(e){problem=String(e);console.warn('Reindeer animation',e)}
  }
  init();
  window.ReindeerAnimation={get ready(){return ready},get error(){return problem},draw(ctx,x,y,size,age,phase){if(!ready)return false;const frame=frames[Math.floor(((age+phase)%duration)/duration*frames.length)%frames.length];ctx.drawImage(frame,x,y,size,size);return true}};
})();

