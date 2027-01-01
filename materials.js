(() => {
  const T = WinterTHREE;
  const vec3 = (x,y,z) => new T.Vector3(x,y,z);
  const glow = `
    varying vec3 vColor;
    varying float vAlpha, vSeed;
    void main(){
      vec2 p=(gl_PointCoord-.5)*2.;
      float r=dot(p,p);
      if(r>1.)discard;
      float soft=exp(-4.6*r)*(1.-smoothstep(.55,1.,r));
      float streak=exp(-35.*abs(p.y)-4.*abs(p.x))+exp(-35.*abs(p.x)-4.*abs(p.y));
      float a=(soft+step(.988,vSeed)*.18*streak)*vAlpha;
      gl_FragColor=vec4(vColor,a);
    }`;
  const spin = `
    vec3 rotateAxis(vec3 p,vec3 n,float a){
      return p*cos(a)+cross(n,p)*sin(a)+n*dot(n,p)*(1.-cos(a));
    }`;
  const flap = `
    vec3 wing(vec3 p,float fold){
      float x=abs(p.x), s=sign(p.x);
      float w=smoothstep(.055,.16,x);
      float a=fold*w;
      float r=x-.055;
      return vec3(mix(p.x,s*(.055+r*cos(a)-p.z*sin(a)),w),p.y,
        mix(p.z,r*sin(a)+p.z*cos(a),w));
    }`;
  function wing(source,uniforms) {
    const material=new T.MeshPhysicalMaterial({
      map:source.map, normalMap:source.normalMap,normalScale:new T.Vector2(.52,.52),
      roughness:.51,metalness:.05,envMapIntensity:.68,sheen:.5,sheenRoughness:.36,
      sheenColor:new T.Color(0x399dff),clearcoat:.22,clearcoatRoughness:.48,
      side:T.DoubleSide,alphaHash:true,forceSinglePass:true
    });
    material.onBeforeCompile=shader=>{
      shader.uniforms.uFold=uniforms.uFold;
      shader.vertexShader='uniform float uFold;\n'+flap+'\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float hinge=sign(position.x)*uFold*smoothstep(.055,.16,abs(position.x));
        float c=cos(hinge),s=sin(hinge);
        objectNormal.xz=mat2(c,s,-s,c)*objectNormal.xz;
      `);
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=wing(position,uFold);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float blue=max(0.,diffuseColor.b-diffuseColor.r);
        float glancing=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
        totalEmissiveRadiance+=diffuseColor.rgb*blue*(.18+glancing*.35);
      `);
    };
    material.customProgramCacheKey=()=> 'morpho-iridescence-1';
    return material;
  }
  function scannedRose(source) {
    const material=new T.MeshPhysicalMaterial({
      map:source.map,roughness:.91,metalness:0,envMapIntensity:.22,
      sheen:.26,sheenColor:new T.Color(0xadc6e0),sheenRoughness:.83,
      side:T.DoubleSide,alphaHash:true,forceSinglePass:true
    });
    material.transparent=true;
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float aTissue;varying float vTissue;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTissue=aTissue;');
      shader.fragmentShader='varying float vTissue;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 albedo=diffuseColor.rgb;
        float lum=dot(albedo,vec3(.20,.62,.18));
        float tone=pow(clamp(lum,0.,1.),.78);
        vec3 ice=mix(vec3(.015,.049,.097),vec3(.59,.73,.79),tone);
        ice+=vec3(.005,.029,.053)*pow(max(0.,albedo.r-albedo.g),.72);
        vec3 foliage=vec3(.025,.065,.080)*(.55+tone*1.15);
        diffuseColor.rgb=mix(foliage,ice,vTissue);
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*.14*vTissue;
      `);
    };
    material.customProgramCacheKey=()=> 'photogrammetry-rose';
    return material;
  }
  function atmosphere(scene,clock,pixelRatio,random,gardenTexture){
    const background=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      depthWrite:false, depthTest:false, uniforms:{
        uTime:clock,uGarden:{value:gardenTexture},
        uAspect:{value:innerWidth/innerHeight},uImageAspect:{value:1672/941}
      },
      vertexShader:`varying vec2 vScreen;void main(){vScreen=uv;gl_Position=vec4(position.xy,.9999,1.);}`,
      fragmentShader:`
        varying vec2 vScreen;uniform float uTime,uAspect,uImageAspect;
        uniform sampler2D uGarden;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        float haze(vec2 p){return n(p)*.55+n(p*2.13+6.)*.27+n(p*4.33+13.)*.12;}
        void main(){
          vec2 p=vScreen;
          float cloud=haze(p*vec2(4.,3.)+vec2(uTime*.012,2.3));
          float cool=exp(-length((p-vec2(.59,.55))*vec2(2.5,1.75))*2.55);
          float warm=exp(-length((p-vec2(.91,.43))*vec2(2.4,3.8))*2.4);
          float shaft=exp(-pow((p.x-p.y*.45-.35)*5.,2.))*smoothstep(.35,1.,p.y);
          vec2 crop=vec2(min(1.,uAspect/uImageAspect),min(1.,uImageAspect/uAspect));
          vec2 imageUV=(p-.5)*crop*.975+.5+vec2(sin(uTime*.08)*.003,cos(uTime*.07)*.002);
          vec3 garden=pow(texture2D(uGarden,imageUV).rgb,vec3(2.2));
          vec3 col=garden*.90+vec3(.0017,.0045,.009)+cool*vec3(.009,.032,.049)*(cloud+.28);
          col+=warm*vec3(.045,.026,.012)*cloud*.45+shaft*vec3(.006,.020,.034)*cloud;
          col*=.78+.22*smoothstep(0.,.42,p.y);
          gl_FragColor=vec4(col,1.);
        }`
    }));
    background.frustumCulled=false;background.renderOrder=-100;
    scene.add(background);
    addEventListener('resize',()=>background.material.uniforms.uAspect.value=innerWidth/innerHeight);
    const coords=[],colors=[],seeds=[];
    for(let i=0;i<3800;i++){
      const distant=i<240;
      coords.push((random()-.5)*23,(random()-.5)*13-1,distant?-4-random()*15:2.9-random()*15);
      const c=new T.Color([0x7bc9ff,0xf6cc8b,0x7fa6cc,0xc2e8f2,0x3d9ba5][i%5]);
      colors.push(c.r,c.g,c.b);seeds.push(distant?.96+random()*.04:random()*.95);
    }
    const g=geometry([['position',coords,3],['color',colors,3],['aSeed',seeds,1]]);
    const motes=new T.Points(g,new T.ShaderMaterial({
      uniforms:{uTime:clock,uPixel:pixelRatio},vertexColors:true,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,
      vertexShader:`
        attribute float aSeed;
        varying vec3 vColor;varying float vAlpha,vSeed;
        uniform float uTime,uPixel;
        void main(){
          vec3 p=position+vec3(sin(aSeed*30.+uTime*.18),sin(aSeed*47.+uTime*.12),sin(aSeed*3.+uTime*.16))*.17;
          vec4 v=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*v;
          float bokeh=step(.958,aSeed);
          gl_PointSize=clamp((mix(11.+aSeed*4.,130.+fract(aSeed*173.3)*450.,bokeh)/-v.z)*uPixel,.70,64.);
          vColor=color;
          vAlpha=mix(.16+aSeed*.24,.12,bokeh)*(.57+.43*sin(aSeed*140.+uTime*.55));
          vSeed=aSeed*.98;
        }`,
      fragmentShader:glow
    }));
    motes.frustumCulled=false;scene.add(motes);
  }
  function butterflyLight(scene,clock,pixelRatio,random){
    const positions=[],colors=[],seeds=[], bands=[];
    for(let i=0;i<22000;i++){
      const u=random(),lane=i%3, angle=u*Math.PI*2.45+lane*.38;
      const radius=1.24+u*1.74+(random()-.5)*(.14+u*.32);
      positions.push(Math.cos(angle)*radius+.60,
        -.42+Math.sin(angle)*(.38+u*.48)+(random()-.5)*(.07+u*.20),
        Math.sin(angle)*radius*.62-.65);
      const palette=[0x67baf4,0x98d6ff,0xffc989,0x9a9ae9];
      const c=new T.Color(palette[random()<.16?2:lane===2?3:lane]);
      colors.push(c.r,c.g,c.b);seeds.push(random());bands.push(u);
    }
    const ribbon=new T.Points(geometry([
      ['position',positions,3],['color',colors,3],['aSeed',seeds,1],['aAlong',bands,1]
    ]),new T.ShaderMaterial({
      uniforms:{uTime:clock,uPixel:pixelRatio},vertexColors:true,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,
      vertexShader:`
        attribute float aSeed,aAlong;
        uniform float uTime,uPixel;
        varying vec3 vColor;varying float vAlpha,vSeed;
        void main(){
          vec3 p=position;
          float a=.09*sin(uTime*.18)+uTime*.025;
          vec2 centered=p.xz-vec2(.60,-.65);
          p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*centered+vec2(.60,-.65);
          p.y+=.08*sin(uTime*.58+aAlong*14.+aSeed*6.);
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp((4.+aSeed*10.+step(.992,aSeed)*18.)*uPixel/-view.z,.65,5.5);
          float wave=.45+.55*pow(.5+.5*sin(aAlong*19.-uTime*1.2+aSeed*4.),2.);
          vAlpha=(.11+aSeed*.22)*wave*smoothstep(0.,.07,aAlong)*(1.-smoothstep(.87,1.,aAlong));
          vColor=color*(.75+.5*aSeed);vSeed=aSeed;
        }`,
      fragmentShader:glow
    }));
    ribbon.frustumCulled=false;scene.add(ribbon);
  }
  function geometry(attributes) {
    const g=new T.BufferGeometry();
    for(const [name,data,size] of attributes)
      g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    return g;
  }
  function lighting(renderer,scene){
    scene.add(new T.HemisphereLight(0xb7d9fa,0x342b35,.69));
    const lamps=[
      [0xe7f5ff,2.30,-3,4,4],[0x81bdff,3.0,3,1,-3],[0xffe8cf,.65,-3,-.2,0]
    ];
    for(const [color,intensity,x,y,z] of lamps){
      const light=new T.DirectionalLight(color,intensity);
      light.position.set(x,y,z);scene.add(light);
    }
    const studio=new T.Scene();studio.background=new T.Color(.04,.055,.075);
    for(const [x,y,z,w,h,c,b] of [
      [-4,4,4,5,6,0xeaf7ff,3],[4,2,-4,2,5,0x8bc7ff,3],[-4,-1,-2,2,3,0xf1c98b,.6]
    ]){
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(b),side:T.DoubleSide}));
      mesh.position.set(x,y,z);mesh.lookAt(0,0,0);studio.add(mesh);
    }
    const pmrem=new T.PMREMGenerator(renderer);
    scene.environment=pmrem.fromScene(studio,.1).texture;pmrem.dispose();
  }
  window.GardenArt={scannedRose,wing,flap,spin,glow,geometry,atmosphere,butterflyLight,lighting,vec3};
})();
