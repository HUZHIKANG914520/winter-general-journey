(() => {
  const T=WinterTHREE, A=GardenArt;
  const vector=A.vec3;
  const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
  const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
  function flatten(mesh) {
    const geometry=new T.BufferGeometry();
    const matrix=mesh.matrixWorld;
    const normalMatrix=new T.Matrix3().getNormalMatrix(matrix);
    const attributes=mesh.geometry.attributes;
    const p=vector(),n=vector(),coords=[],normals=[],uv=[];
    for(let i=0;i<attributes.position.count;i++){
      p.fromBufferAttribute(attributes.position,i).applyMatrix4(matrix);coords.push(p.x,p.y,p.z);
      if(attributes.normal){
        n.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normalMatrix);
        normals.push(n.x,n.y,n.z);
      }
      if(attributes.uv)uv.push(attributes.uv.getX(i),attributes.uv.getY(i));
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    if(normals.length)geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    if(uv.length)geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(Array.from(mesh.geometry.index.array));
    if(!normals.length)geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    return geometry;
  }
  function individualPetals(geometry) {
    const p=geometry.attributes.position;
    const weld=new Map(),parent=new Int32Array(p.count),welded=new Int32Array(p.count);
    for(let i=0;i<p.count;i++){
      parent[i]=i;
      const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(',');
      if(!weld.has(key))weld.set(key,i);
      welded[i]=weld.get(key);
    }
    function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
    const parts=new Map(),indices=geometry.index.array;
    for(let i=0;i<indices.length;i+=3){
      const a=root(welded[indices[i]]),b=root(welded[indices[i+1]]),c=root(welded[indices[i+2]]);
      parent[b]=a;parent[c]=a;
    }
    for(let i=0;i<indices.length;i+=3){
      const part=root(welded[indices[i]]);
      if(!parts.has(part))parts.set(part,[]);
      parts.get(part).push(indices[i],indices[i+1],indices[i+2]);
    }
    return [...parts.values()];
  }
  function sliceGeometry(geometry,triangles) {
    const indexBySource=new Map(),source=[],indices=[];
    for(const index of triangles){
      if(!indexBySource.has(index)){indexBySource.set(index,source.length);source.push(index)}
      indices.push(indexBySource.get(index));
    }
    const sliced=new T.BufferGeometry();
    for(const name of ['position','normal','uv']){
      const s=geometry.attributes[name];
      if(!s)continue;
      const data=new Float32Array(source.length*s.itemSize);
      for(let j=0;j<source.length;j++){
        for(let k=0;k<s.itemSize;k++)data[j*s.itemSize+k]=s.array[source[j]*s.itemSize+k];
      }
      sliced.setAttribute(name,new T.BufferAttribute(data,s.itemSize));
    }
    sliced.setIndex(indices);return sliced;
  }
  // Area-weighted samples from the same meshes rendered by the solid scene.
  function sampleSurface(parts,count,random,callback) {
    const rows=[],weights=[],a=vector(),b=vector(),c=vector(),d=vector(),e=vector();
    let total=0;
    for(const part of parts){
      const g=part.geometry,p=g.attributes.position,index=g.index.array;
      for(let i=0;i<index.length;i+=3){
        const ia=index[i],ib=index[i+1],ic=index[i+2];
        a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);
        total+=d.subVectors(b,a).cross(e.subVectors(c,a)).length()*.5;
        rows.push({part,ia,ib,ic});weights.push(total);
      }
    }
    for(let i=0;i<count;i++){
      const target=random()*total;
      let lo=0,hi=weights.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(weights[mid]<target)lo=mid+1;else hi=mid}
      const {part,ia,ib,ic}=rows[lo],s=Math.sqrt(random()),t=random();
      const wa=1-s,wb=s*(1-t),wc=s*t,p=part.geometry.attributes.position;
      a.fromBufferAttribute(p,ia).multiplyScalar(wa);
      a.addScaledVector(b.fromBufferAttribute(p,ib),wb).addScaledVector(c.fromBufferAttribute(p,ic),wc);
      callback(a,part,ia,ib,ic,wa,wb,wc);
    }
  }
  function buildButterflies(gltf,scene,clock,pixel,random,count){
    let source;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(mesh=>{if(mesh.isMesh&&!source)source=mesh});
    const g=flatten(source);
    // Source axes: width X, dorsal Y, body length Z. The resting dorsal side faces +Z.
    g.rotateX(Math.PI/2);
    g.computeBoundingBox();
    const b=g.boundingBox,c=b.getCenter(vector()),factor=1.18/(b.max.x-b.min.x);
    g.translate(-c.x,-c.y,-c.z+.001);g.scale(factor,factor,factor);
    const p=[],colors=[],seeds=[];
    sampleSurface([{geometry:g}],5000,random,point=>{
      p.push(point.x,point.y,point.z);seeds.push(random());
      const c=new T.Color(random()<.09?0xe1f9ff:0x34a9ef);
      colors.push(c.r,c.g,c.b);
    });
    const particleGeometry=A.geometry([['position',p,3],['color',colors,3],['aSeed',seeds,1]]);
    return Array.from({length:count},(_,index)=>{
      const group=new T.Group();
      group.scale.setScalar([.76,.45,.52,.34,.39,.31,.37,.29][index]);
      const U={uFold:{value:0},uPixel:pixel,uTime:clock,uMix:{value:0},uScatter:{value:0}};
      const mesh=new T.Mesh(g,A.wing(source.material,U));
      const particles=new T.Points(particleGeometry,new T.ShaderMaterial({
        uniforms:U,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`
          attribute float aSeed;
          uniform float uFold,uPixel,uTime,uMix,uScatter;
          varying vec3 vColor;varying float vAlpha,vSeed;
          ${A.flap}
          void main(){
            vec3 p=wing(position,uFold);
            p+=vec3(sin(uTime*2.+aSeed*16.),cos(uTime*2.+aSeed*60.),sin(uTime*3.+aSeed*25.))*.032*uMix;
            vec3 spread=vec3(sin(aSeed*1927.4),cos(aSeed*2189.7),sin(aSeed*3091.6))* (1.4+2.5*fract(aSeed*719.));
            p=mix(p,spread,uScatter);
            vec4 v=modelViewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*v;
            gl_PointSize=clamp((7.+aSeed*13.)*uPixel/-v.z,.8,6.0);
            vColor=color*(.80+aSeed*.92);
            vAlpha=uMix*(.22+.48*aSeed);
            vSeed=aSeed;
          }`,
        fragmentShader:A.glow
      }));
      group.add(mesh,particles);scene.add(group);
      return {group,mesh,particles,U,position:vector(),history:[],phase:index*1.37};
    });
  }
  function buildScannedFlower(gltf,scene,clock,pixel,random,count){
    let source;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(mesh=>{if(mesh.isMesh&&!source)source=mesh});
    const original=flatten(source);
    const pieces=individualPetals(original).sort((a,b)=>b.length-a.length);
    const geometry=sliceGeometry(original,pieces[0]);
    geometry.computeBoundingBox();
    const box=geometry.boundingBox,center=box.getCenter(vector()),size=box.getSize(vector());
    // Keep the particular shape of the scanned flower. Move only the tissue above the calyx.
    center.y=box.min.y+size.y*.605;
    const scale=3.17/Math.max(size.x,size.z);
    geometry.translate(-center.x,-center.y,-center.z);geometry.scale(scale,scale,scale);
    geometry.computeVertexNormals();
    const point=vector(),p=geometry.attributes.position;
    const closed=new Float32Array(p.count*3),tissue=new Float32Array(p.count);
    const radius=Math.max(size.x,size.z)*scale*.5;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i);
      const r=Math.hypot(point.x,point.z),n=r/radius;
      const theta=Math.atan2(point.z,point.x);
      const w=smooth(-1.03,-.46,point.y)*smooth(.14,.87,n);
      tissue[i]=smooth(-1.07,-.63,point.y);
      const hingeY=-.66+.21*smooth(.24,.78,n),hingeR=.31+.21*smooth(.38,.95,n);
      const angle=w*(.62+.15*Math.sin(theta*5.+point.y*.9));
      const a=r-hingeR,b=point.y-hingeY;
      const rr=Math.max(.045,hingeR+a*Math.cos(angle)-b*Math.sin(angle));
      const yy=hingeY+a*Math.sin(angle)+b*Math.cos(angle);
      const curl=theta+w*.087*Math.sin(theta*4.+.71);
      closed[i*3]=w>.0001?rr*Math.cos(curl):point.x;
      closed[i*3+1]=w>.0001?yy:point.y;
      closed[i*3+2]=w>.0001?rr*Math.sin(curl):point.z;
    }
    const closedAttribute=new T.BufferAttribute(closed,3);
    const closedGeometry=geometry.clone();
    closedGeometry.setAttribute('position',closedAttribute);closedGeometry.computeVertexNormals();
    geometry.morphAttributes.position=[closedAttribute];
    geometry.morphAttributes.normal=[closedGeometry.getAttribute('normal')];
    geometry.setAttribute('aTissue',new T.BufferAttribute(tissue,1));
    const group=new T.Group(),material=A.scannedRose(source.material);
    const solid=new T.Mesh(geometry,material);group.add(solid);
    const mask=new T.Mesh(geometry,new T.MeshBasicMaterial({
      side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2
    }));
    group.add(mask);
    const atlas=source.material.map?.image;
    let pixels=null,iw=0,ih=0;
    if(atlas?.width&&atlas?.height){
      const c=document.createElement('canvas');
      iw=c.width=atlas.width;ih=c.height=atlas.height;
      const cx=c.getContext('2d',{willReadFrequently:true});
      cx.drawImage(atlas,0,0);pixels=cx.getImageData(0,0,iw,ih).data;
    }
    const uv=geometry.attributes.uv,normal=geometry.attributes.normal,faceNormal=vector();
    const positions=[],closedPositions=[],colors=[],cloud=[],seeds=[],dew=[];
    sampleSurface([{geometry}],count,random,(pos,part,a,b,c,x,y,z)=>{
      faceNormal.set(normal.getX(a)*x+normal.getX(b)*y+normal.getX(c)*z,
        normal.getY(a)*x+normal.getY(b)*y+normal.getY(c)*z,normal.getZ(a)*x+normal.getZ(b)*y+normal.getZ(c)*z).normalize().multiplyScalar(.008);
      positions.push(pos.x+faceNormal.x,pos.y+faceNormal.y,pos.z+faceNormal.z);
      for(let k=0;k<3;k++)closedPositions.push(closed[3*a+k]*x+closed[3*b+k]*y+closed[3*c+k]*z+faceNormal.getComponent(k));
      const tint=tissue[a]*x+tissue[b]*y+tissue[c]*z,roll=random();
      if(dew.length<34&&tint>.78&&pos.z>.2&&random()<.014)dew.push(pos.clone().addScaledVector(faceNormal,1.8));
      const px=Math.min(iw-1,Math.floor(iw*clamp(uv.getX(a)*x+uv.getX(b)*y+uv.getX(c)*z)));
      const py=Math.min(ih-1,Math.floor(ih*clamp(uv.getY(a)*x+uv.getY(b)*y+uv.getY(c)*z)));
      const i=(py*iw+px)*4;
      const tone=pixels?(.25*pixels[i]+.58*pixels[i+1]+.17*pixels[i+2])/255:.7;
      const color=new T.Color(roll<.10?0xffd694:roll<.29?0xc0a2ef:0x57baff);
      color.lerp(new T.Color(0xe2f8ff),tint*smooth(.18,.93,tone)*.83);
      color.multiplyScalar(.45+.82*smooth(.15,.89,tone));
      if(tint<.4)color.multiplyScalar(.36);
      colors.push(color.r,color.g,color.b);
      const az=random()*Math.PI*2,r=1.36+random()*2.91;
      cloud.push(Math.cos(az)*r,(random()-.54)*4.25,Math.sin(az)*r*.77);
      seeds.push(random());
    });
    const pg=A.geometry([
      ['position',positions,3],['aClosed',closedPositions,3],['color',colors,3],['aCloud',cloud,3],['aSeed',seeds,1]
    ]);
    const U={uTime:clock,uPixel:pixel,uClose:{value:0},uGather:{value:1},uOpacity:{value:0}};
    const particles=new T.Points(pg,new T.ShaderMaterial({
      uniforms:U,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec3 aCloud,aClosed;attribute float aSeed;
        uniform float uTime,uPixel,uClose,uGather,uOpacity;
        varying vec3 vColor;varying float vAlpha,vSeed;
        ${A.spin}
        void main(){
          vec3 target=mix(position,aClosed,uClose);
          float f=smoothstep(0.,1.,clamp(uGather*1.23-aSeed*.23,0.,1.));
          vec3 src=rotateAxis(aCloud,vec3(0.,1.,0.),(1.-f)*2.2+uTime*.24);
          src.xy*=mix(2.5,1.,uGather);
          src.y+=sin(aSeed*34.+uTime*.9)*.24;
          vec3 arc=vec3(-src.z,.28*cos(aSeed*21.),src.x)*sin(f*3.14159265)*.38;
          vec4 v=modelViewMatrix*vec4(mix(src,target,f)+arc,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((8.+aSeed*19.+step(.972,aSeed)*23.)*uPixel/-v.z,.85,8.);
          vColor=color*(.82+aSeed*1.35);
          vAlpha=uOpacity*mix(.19,1.,uGather)*(.27+aSeed*.66)*(.76+.24*sin(uTime*3.+aSeed*99.));
          vSeed=aSeed;
        }`,
      fragmentShader:A.glow
    }));
    particles.frustumCulled=false;group.add(particles);
    const drops=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshPhysicalMaterial({color:0xd8f4ff,roughness:.12,metalness:.08,transparent:true,opacity:.55,clearcoat:1,depthWrite:false}),dew.length);
    drops.name='dew';const transform=new T.Object3D();
    dew.forEach((pos,i)=>{transform.position.copy(pos);transform.scale.setScalar(.012+(i%5)*.0025);transform.updateMatrix();drops.setMatrixAt(i,transform.matrix)});
    drops.instanceMatrix.needsUpdate=true;group.add(drops);scene.add(group);
    return {
      group,points:count,kind:'photogrammetry',vertexCount:p.count,parts:[],
      update(open,materialMix,formation){
        const morph=(1-smooth(0,1,open))*.32;
        drops.visible=open>.84&&formation>.96;
        solid.morphTargetInfluences[0]=morph;
        mask.morphTargetInfluences[0]=morph;
        mask.visible=materialMix>.97&&formation>.945;
        U.uClose.value=morph;U.uOpacity.value=materialMix;U.uGather.value=formation;
        material.opacity=1-materialMix;solid.visible=materialMix<.996;particles.visible=materialMix>.004;
      },
      get morph(){return solid.morphTargetInfluences[0]}
    };
  }
  window.GardenParts={buildScannedFlower,buildButterflies,clamp,smooth};
})();
