/* Native spatial light filaments, temporal emission, HDR bloom and ray-marched smoke.
   Generated geometry only. Reference: Douyin 7582257518262242598. */
(() => {
 'use strict';
 const TAU=Math.PI*2,hash=n=>{const a=Math.sin(n*127.13+47.77)*43758.5453;return a-Math.floor(a);},clamp=x=>Math.max(0,Math.min(1,x));
 const canvas=document.createElement('canvas');canvas.id='vangoghSky';canvas.hidden=true;canvas.setAttribute('aria-label','旋焰烟火：立体光焰、流动余烬和受光烟雾');document.querySelector('#winter-world').append(canvas);
 const style=document.createElement('style');style.textContent='#vangoghSky{position:fixed;inset:0;width:100%;height:100%;z-index:1;mix-blend-mode:screen;pointer-events:none;display:block}#vangoghSky[hidden],body.never-hide-hdr #vangoghSky{display:none}';document.head.append(style);
 let burstOffset=0,burstCount=0;let quality="retina";let gl,ready=false,failed=false,error='',pointsVAO,quadVAO,pointProgram,historyProgram,fogProgram,composeProgram,count=0,W=0,H=0,Fw=0,Fh=0,front=0,lastTime=-1,frames=0,hdr=false,geometryCount=0;let emission=[],fogTarget;const cache=new Map();
 const quad=`#version 300 es
 precision highp float;out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
 const pointVS=`#version 300 es
 precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec3 aCentre;layout(location=2)in vec4 aData;
 uniform vec3 uEye,uRight,uUp,uForward,uCentre,uTint;uniform float uTime,uAge,uScale,uAspect,uDpr,uGain,uScatter,uPattern;out vec3 vCol;out float vAlpha;
 vec3 field(vec3 p,float t){return vec3(sin(p.y*3.1+p.z*1.9+t*.31)+.5*cos(p.y*6.3-p.x*2.1-t*.17),sin(p.z*3.7+p.x*2.7-t*.26),cos(p.x*3.3+p.y*2.5+t*.22));}
 void main(){float seed=aData.x,along=aData.y,kind=aData.z;vec3 p=aPos-aCentre;float radius=length(p.xy),angle=uAge*(.13+.11*exp(-radius*radius*6.))+sin(uTime*.42+aCentre.x*4.)*.09;float c=cos(angle),s=sin(angle);p.xy=mat2(c,-s,s,c)*p.xy;
 p+=field(aPos*1.9,uTime)*(.025+.028*radius)+field(aPos*5.7,uTime*.8)*.008;
 

 if(uPattern>.5){
    float travel=max(0.,uAge-(1.-along)*.72);
    float expansion=(1.-exp(-travel*.66))*.94;
    float petal=1.;
    if(uPattern>1.5 && uPattern<2.5){
      float az=atan(aPos.y,aPos.x);
      petal=1.;
    }
    p=aPos*expansion*petal;
    float gravity=uPattern>2.5?.042:.017;
    p.y-=travel*travel*gravity*(.8+seed*.4);
    p.xy+=vec2(sin(seed*91.+travel*.9),cos(seed*67.+travel*.7))*.014*travel;
 }
 p+=aCentre;p+=vec3(sin(seed*171.+uTime*.31),cos(seed*93.+uTime*.23),sin(seed*121.-uTime*.24))*uScatter*(.25+seed*.55);p.z+=sin(uTime*.31+p.x*2.5+p.y*1.3)*.038;
 float ignition=kind>1.5?.3:kind>.5?.48+seed*.8:seed*.22,opening=smoothstep(ignition,ignition+1.7,uAge),reveal=smoothstep(along-.08,along+.05,opening*(.85+seed*.3));
 if(uPattern>.5)reveal=smoothstep((1.-along)*.72,(1.-along)*.72+.10,uAge);
 float life=(1.-smoothstep(3.4+seed*1.8,7.8,uAge))*smoothstep(0.,.13,uAge);float fall=max(0.,uAge-2.1)*mix(1.,1.45,step(2.5,uPattern));p.y-=fall*fall*(kind>1.5?.019:.004)*(1.+seed);
 vec3 world=p*uScale*(.16+.84*smoothstep(0.,1.65,uAge))+uCentre;vec3 q=world-uEye;float depth=dot(q,uForward);gl_Position=vec4(dot(q,uRight)*1.8/uAspect,dot(q,uUp)*1.8,depth*.999-.1,depth);
 float sparkle=pow(.5+.5*sin(uTime*(7.+seed*9.)+seed*171.),9.);float bright=.28+pow(seed,3.)*1.0+sparkle*.6;
 gl_PointSize=clamp((kind>1.5?1.8:1.15+seed*1.8)*uDpr*8.6/depth*(uPattern>1.5&&uPattern<2.5?1.72:1.),.65,12.0*uDpr);
 vec3 white=vec3(1.,1.05,1.12);vCol=mix(uTint,white,pow(seed,5.)*.42)*(1.4+bright*2.);vAlpha=life*reveal*aData.w*uGain*.24*(uPattern>2.5?1.25:1.);if(depth<.2)vAlpha=0.;}
 `;
 const pointFS=`#version 300 es
 precision highp float;in vec3 vCol;in float vAlpha;out vec4 frag;void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p)*4.;if(r>1.)discard;float a=exp(-r*5.)*vAlpha;frag=vec4(vCol*a,a);}`;
 const historyFS=`#version 300 es
 precision highp float;in vec2 uv;uniform sampler2D uPrevious;uniform float uKeep,uTime;uniform vec2 uTexel;out vec4 frag;void main(){vec2 d=vec2(sin(uv.y*11.+uTime*.3),cos(uv.x*9.-uTime*.2))*uTexel*.22;frag=texture(uPrevious,uv+d)*uKeep;}`;
 const fogFS=`#version 300 es
 precision highp float;in vec2 uv;uniform vec3 uEye,uRight,uUp,uForward;uniform vec2 uSize;uniform float uTime,uRedAge,uBlueAge;out vec4 frag;
 float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float fbm(vec3 p){float v=noise(p)*.58;v+=noise(p*2.03+4.1)*.28;v+=noise(p*4.17-3.7)*.14;return v;}
 float envelope(float age){return smoothstep(.1,2.,age)*(1.-smoothstep(6.,10.,age));}
 void main(){vec2 q=uv*2.-1.;float aspect=uSize.x/uSize.y;vec3 ray=normalize(uForward+uRight*q.x*aspect/1.8+uUp*q.y/1.8);vec3 col=mix(vec3(.0018,.0033,.008),vec3(.006,.012,.027),1.-uv.y);
 float stream=fbm(vec3(ray.x*4.,ray.y*4.,ray.z*4.+uTime*.015));col+=vec3(.018,.008,.035)*smoothstep(.5,.78,stream)*smoothstep(.0,.8,uv.y);
 vec2 skyP=(uv-vec2(.70,.84))*vec2(aspect,1.5);float sr=length(skyP),sa=atan(skyP.y,skyP.x);float twist=sa*3.+pow(sr+.001,.78)*17.+fbm(vec3(skyP*4.,uTime*.012))*4.;float wisps=smoothstep(-.2,.90,sin(twist))*fbm(vec3(skyP*8.,uTime*.018))*exp(-sr*sr*2.3);vec3 skyTint=mix(vec3(.032,.047,.12),vec3(.13,.027,.10),.5+.5*sin(twist*.4));col+=skyTint*wisps*.52;

 float red=envelope(uRedAge),blue=envelope(uBlueAge),trans=1.;
 for(int i=0;i<12;i++){float d=3.5+float(i)*.77;vec3 p=uEye+ray*d;vec3 wind=vec3(uTime*.045,0.,uTime*.018);float n=fbm(p*.57-wind+fbm(p*.22+uTime*.008)*2.0);
 float cloud=exp(-dot((p-vec3(.3,-1.45,0.))*vec3(.20,.53,.26),(p-vec3(.3,-1.45,0.))*vec3(.20,.53,.26)));
 float density=smoothstep(.42,.73,n)*cloud*(.06+.11*max(red,blue));float opacity=1.-exp(-density*.77);float dr=length(p-vec3(-1.,.35,0.)),db=length(p-vec3(.3,.4,0.));
 vec3 lighting=vec3(.015,.023,.042)+vec3(.58,.12,.32)*red*exp(-dr*dr*.045)+vec3(.15,.51,.98)*blue*exp(-db*db*.042);
 col+=lighting*opacity*trans;trans*=1.-opacity;}
 // Fine distant stars and a low, unobtrusive winter horizon.
 vec2 cell=floor(uv*uSize*.32);float star=hash(vec3(cell,1.));col+=vec3(.08,.12,.19)*pow(star,2400.)*(.65+.35*sin(uTime*.35+star*199.));float horizon=exp(-pow((uv.y-.095)*18.,2.));col+=vec3(.008,.013,.023)*horizon;frag=vec4(col,1.);}`;
 const composeFS=`#version 300 es
 precision highp float;in vec2 uv;uniform sampler2D uEmission,uFog;uniform vec2 uTexel;uniform float uShore,uTime;out vec4 frag;
 vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 void main(){vec3 light=texture(uEmission,uv).rgb,bloom=vec3(0.);float weight=0.;for(int i=0;i<16;i++){float a=float(i)*2.399963,r=2.+sqrt(float(i)+.5)*3.3;vec2 o=vec2(cos(a),sin(a))*r*uTexel;float w=exp(-float(i)*.10);bloom+=texture(uEmission,uv+o).rgb*w;weight+=w;}bloom/=weight;
 vec3 broad=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 o=vec2(cos(a),sin(a))*uTexel*34.;broad+=texture(uEmission,uv+o).rgb*.125;}
 vec3 col=texture(uFog,uv).rgb*.32+light*1.18+bloom*1.52+broad*.46;
 if(uv.y<uShore+.014){
   float depth=clamp((uShore-uv.y)/max(.1,uShore),0.,1.);
   vec2 reflection=vec2(uv.x+sin(depth*110.+uTime*2.7)*(.001+depth*.004),uShore+depth*.70);
   vec3 water=texture(uEmission,reflection).rgb;
   water+=texture(uEmission,reflection+vec2(.004,0.)).rgb*.35;
   water+=texture(uEmission,reflection-vec2(.004,0.)).rgb*.35;
   vec3 reflected=water*(1.-depth)*(.28+.17*sin(depth*165.+uTime*.85))*vec3(.77,.91,1.0);
   col=mix(reflected,col,smoothstep(uShore-.011,uShore+.014,uv.y));
 }
 col=tone(col*1.35);col=pow(col,vec3(.82));float vig=1.-.20*pow(length((uv-.5)*vec2(1.0,1.1)),1.7);frag=vec4(col*vig,1.);}`;
 function program(v,f){function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
 function U(p,n){let m=cache.get(p);if(!m){m=new Map();cache.set(p,m);}if(!m.has(n))m.set(n,gl.getUniformLocation(p,n));return m.get(n);}
 function geometry(){const out=[];let strands=0, pointIndex=0;function put(p,c,seed,u,kind,a){if(++pointIndex%2===0)return;out.push(...p,...c,seed,u,kind,a);}
  function whirl(cx,cy,r,rot,arms,lanes,id){const c=[cx,cy,(hash(id)-.5)*.25];for(let arm=0;arm<arms;arm++)for(let lane=0;lane<lanes;lane++){strands++;const key=id*991+arm*71+lane,seed=hash(key),offset=(lane/(lanes-1)-.5),end=.77+hash(key+30)*.38,N=Math.round(190*r/.48)+75;for(let j=0;j<N;j++){const u=j/(N-1),rr=r*(.025+Math.pow(u,.89)*end*(1.+offset*.18)),theta=rot+arm/arms*TAU+(1-u)**.82*TAU*(.78+offset*.10)+offset*.14+Math.sin(u*7+id)*.035;
    const thick=Math.sin(u*Math.PI)*r*.008,px=cx+Math.cos(theta)*rr+Math.sin(u*33+key)*thick,py=cy+Math.sin(theta)*rr+Math.cos(u*27+key)*thick,pz=c[2]+Math.sin(theta*1.4+u*2)*r*.42+(hash(key+j)-.5)*r*.065;
    put([px,py,pz],c,seed,u,0,.44+hash(key+1)*.50);if(j%2===0)put([px+(hash(j+key)-.5)*r*.035,py+(hash(j*3+key)-.5)*r*.035,pz+.03],c,hash(key+j*2),u,0,.18);}}}
  whirl(-.035,.018,.40,.18,3,36,19);for(let i=0;i<7;i++){const a=i/7*TAU+.12+(hash(i+12)-.5)*.62,r=.52+hash(i+6)*.26;whirl(Math.cos(a)*r,Math.sin(a)*r,.075+hash(i+5)*.16,-a+hash(i)*2,2+i%2,22,31+i);}
  for(let i=0;i<140;i++){const a=i*2.399963,r=.46+hash(i+21)*.44,c=[Math.cos(a)*r,Math.sin(a)*r,(hash(i+64)-.5)*.48],size=.026+hash(i+33)*.086,n=12+Math.round(hash(i+42)*10);for(let j=0;j<n;j++){strands++;const angle=j/n*TAU+hash(i)*2;for(let k=0;k<31;k++){const u=k/30,theta=angle+u*.48*Math.sin(i*4),rr=size*u;put([c[0]+Math.cos(theta)*rr,c[1]+Math.sin(theta)*rr+u*u*size*.2,c[2]+Math.sin(j*3)*rr*.4],c,hash(i*77+j),u,1,.48);}}}
  for(let i=0;i<11000;i++){const a=hash(i+20)*TAU,r=Math.sqrt(hash(i*3+71));put([Math.cos(a)*r,Math.sin(a)*r,(hash(i+2)-.5)*.6],[0,0,0],hash(i*7),hash(i+4),2,.14);}
  
  geometryCount=strands;burstOffset=out.length/10;
  // Each streak stores a separate 3-D direction and delayed samples along its wake.
  const rays=2350,segments=36;
  for(let i=0;i<rays;i++){
    const seed=hash(i*1.719+135.3),az=hash(i*4.17+41.)*TAU;
    const elevation=hash(i*6.71+97.)*2.-1.,side=Math.sqrt(Math.max(0,1-elevation*elevation));
    const speed=.58+hash(i*3.47+5.)*.52;
    const direction=[Math.cos(az)*side*speed,elevation*speed,Math.sin(az)*side*speed*.62];
    const kind=i%11===0?2:i%7===0?1:0;
    for(let j=0;j<segments;j++){
      const along=j/(segments-1);
      out.push(...direction,0,0,0,seed,along,kind,.30+.70*Math.pow(along,1.7));
    }
  }
  burstCount=out.length/10-burstOffset;
  return new Float32Array(out);
 }
 function init(){if(ready||failed)return;try{gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL2 unavailable');hdr=!!gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');pointProgram=program(pointVS,pointFS);historyProgram=program(quad,historyFS);fogProgram=program(quad,fogFS);composeProgram=program(quad,composeFS);quadVAO=gl.createVertexArray();pointsVAO=gl.createVertexArray();gl.bindVertexArray(pointsVAO);const data=geometry();count=data.length/10;const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);for(const [loc,size,offset]of [[0,3,0],[1,3,12],[2,4,24]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,40,offset);}ready=true;}catch(e){failed=true;error=e.message;console.warn('Swirl fireworks:',error);}}
 function target(w,h){const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Emission framebuffer unavailable');gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return{texture,fbo};}
 function resize(w,h){const dpr=quality==="ultra"?Math.min(3840/w,3):Math.min(Math.max(devicePixelRatio||1,1),1.4,Math.sqrt(2600000/(w*h))),nw=Math.round(w*dpr),nh=Math.round(h*dpr);if(nw===W&&nh===H)return;for(const t of [...emission,fogTarget].filter(Boolean)){gl.deleteFramebuffer(t.fbo);gl.deleteTexture(t.texture);}canvas.width=W=nw;canvas.height=H=nh;Fw=Math.round(W*.28);Fh=Math.round(H*.28);emission=[target(W,H),target(W,H)];fogTarget=target(Fw,Fh);front=0;lastTime=-1;}
 const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function draw(ctx,w,h,time){init();if(!ready)return;resize(w,h);canvas.hidden=false;const local=((time%18)+18)%18,red=window.WinterShow.ages[0],blue=window.WinterShow.ages[1],s=window.WinterShow.camera,yaw=(s.yaw||0)*.26,pitch=(s.pitch||0)*.20,dist=8.6/Math.max(.65,s.zoom||1)*Math.max(1,h/w*.78),eye=[dist*Math.sin(yaw)*Math.cos(pitch),dist*Math.sin(pitch),dist*Math.cos(yaw)*Math.cos(pitch)],forward=norm(eye.map(v=>-v)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),dt=time-lastTime,keep=dt>0&&dt<.15?Math.exp(-dt*9):0;lastTime=time;
  function camera(p){gl.useProgram(p);gl.uniform3fv(U(p,'uEye'),eye);gl.uniform3fv(U(p,'uRight'),right);gl.uniform3fv(U(p,'uUp'),up);gl.uniform3fv(U(p,'uForward'),forward);gl.uniform1f(U(p,'uTime'),time);}
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,fogTarget.fbo);gl.viewport(0,0,Fw,Fh);camera(fogProgram);gl.bindVertexArray(quadVAO);gl.uniform2f(U(fogProgram,'uSize'),w,h);gl.uniform1f(U(fogProgram,'uRedAge'),red);gl.uniform1f(U(fogProgram,'uBlueAge'),blue);gl.drawArrays(gl.TRIANGLES,0,3);
  const next=1-front;gl.bindFramebuffer(gl.FRAMEBUFFER,emission[next].fbo);gl.viewport(0,0,W,H);gl.useProgram(historyProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,emission[front].texture);gl.uniform1i(U(historyProgram,'uPrevious'),0);gl.uniform1f(U(historyProgram,'uKeep'),keep);gl.uniform1f(U(historyProgram,'uTime'),time);gl.uniform2f(U(historyProgram,'uTexel'),1/W,1/H);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);camera(pointProgram);gl.bindVertexArray(pointsVAO);gl.uniform1f(U(pointProgram,'uAspect'),w/h);gl.uniform1f(U(pointProgram,'uDpr'),W/w);gl.uniform1f(U(pointProgram,'uGain'),1-keep);gl.uniform1f(U(pointProgram,'uScatter'),s.scatter||0);
  for(const e of window.WinterShow.visible(time)){if(e.age<0){continue;}if(e.age>9)continue;gl.uniform1f(U(pointProgram,'uGain'),(1-keep)*(e.kind===2?.48:1.0));gl.uniform3f(U(pointProgram,'uCentre'),e.x,e.y,e.z);gl.uniform3fv(U(pointProgram,'uTint'),e.tint);gl.uniform1f(U(pointProgram,'uAge'),e.age);gl.uniform1f(U(pointProgram,'uPattern'),e.kind);gl.uniform1f(U(pointProgram,'uScale'),e.scale);gl.drawArrays(gl.POINTS,e.kind===0?0:burstOffset,e.kind===0?burstOffset:burstCount);}
  front=next;gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.useProgram(composeProgram);gl.bindVertexArray(quadVAO);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,emission[front].texture);gl.uniform1i(U(composeProgram,'uEmission'),0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,fogTarget.texture);gl.uniform1i(U(composeProgram,'uFog'),1);gl.uniform2f(U(composeProgram,'uTexel'),1/W,1/H);gl.uniform1f(U(composeProgram,'uShore'),1-window.WinterShow.shore);gl.uniform1f(U(composeProgram,'uTime'),time);gl.drawArrays(gl.TRIANGLES,0,3);frames++;
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;failed=true;error='图形上下文已暂停';});
 document.querySelectorAll('[data-quality]').forEach(b=>b.addEventListener('click',()=>{quality=b.dataset.quality;}));
 canvas.addEventListener('webglcontextrestored',()=>{ready=failed=false;error='';cache.clear();emission=[];fogTarget=null;W=H=0;lastTime=-1;init();});
 window.VanGoghFireworks={draw,createPattern:geometry,hide(){canvas.hidden=true;},get status(){return{ready,failed,error,time:lastTime,filaments:geometryCount,particles:count,frames,quality,width:W,height:H,hdr,native:true,glError:gl?.getError()??0,reference:'7582257518262242598'};}};
})();
