(() => {
  'use strict';
  const panel=document.querySelector('#opening .mono-panel');
  const opening=document.getElementById('opening');
  const images=panel&&[panel.querySelector('.figure-reimu'),panel.querySelector('.figure-marisa')];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!panel||images.some(i=>!i)||motion.matches)return;
  const canvas=document.createElement('canvas');
  canvas.className='live-wind';
  canvas.setAttribute('aria-hidden','true');
  canvas.width=768;canvas.height=1024;
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});
  if(!gl)return;
  const vertex='attribute vec2 pos; varying vec2 uv; void main(){uv=vec2((pos.x+1.0)*.5,(1.0-pos.y)*.5);gl_Position=vec4(pos,0.,1.);}';
  const fragment=`
    precision mediump float;
    varying vec2 uv;
    uniform sampler2D reimu;
    uniform sampler2D marisa;
    uniform float time;
    float envelope(vec2 p,vec2 c,vec2 r){
      vec2 d=(p-c)/r;
      float q=max(0.0,1.0-dot(d,d));
      return q*q;
    }
    vec2 breeze(vec2 p,vec2 c,vec2 r,vec2 amp,float period,float phase){
      float f=envelope(p,c,r);
      float wave=sin(time*6.2831853/period+phase+p.y*12.0);
      float second=sin(time*6.2831853/(period*1.37)+phase+p.x*9.0);
      return f*amp*vec2(wave,second);
    }
    void main(){
      vec2 p=uv;
      vec2 a=vec2(0.0);
      vec2 b=vec2(0.0);
      // Reimu: ribbon tips, loose hair, hanging sleeves and the skirt hem.
      a+=breeze(p,vec2(.405,.158),vec2(.115,.095),vec2(.010,.003),6.8,0.0);
      a+=breeze(p,vec2(.423,.341),vec2(.075,.10),vec2(.014,.004),5.9,1.1);
      a+=breeze(p,vec2(.225,.346),vec2(.075,.075),vec2(.009,.004),6.5,2.2);
      a+=breeze(p,vec2(.128,.552),vec2(.068,.14),vec2(.012,.006),7.7,1.4);
      a+=breeze(p,vec2(.370,.600),vec2(.105,.12),vec2(.009,.004),8.1,.8);
      a+=breeze(p,vec2(.259,.666),vec2(.218,.10),vec2(.010,.005),8.7,2.7);
      // Marisa: hat brim, free locks, braid, apron bow and skirt hem.
      b+=breeze(p,vec2(.745,.157),vec2(.11,.07),vec2(.007,.003),8.0,1.7);
      b+=breeze(p,vec2(.575,.330),vec2(.095,.10),vec2(.013,.005),6.1,2.4);
      b+=breeze(p,vec2(.743,.352),vec2(.066,.075),vec2(.010,.004),6.7,.4);
      b+=breeze(p,vec2(.558,.505),vec2(.072,.105),vec2(.011,.006),7.3,2.1);
      b+=breeze(p,vec2(.714,.663),vec2(.22,.11),vec2(.012,.006),8.5,1.3);
      vec4 A=texture2D(reimu,p+a);
      vec4 B=texture2D(marisa,p+b);
      // Premultiplied alpha: retain antialiased silhouette edges.
      vec3 rgb=B.rgb*B.a+A.rgb*A.a*(1.0-B.a);
      float alpha=B.a+A.a*(1.0-B.a);
      gl_FragColor=vec4(rgb,alpha);
    }
  `;
  function shader(type,source){
    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('Live intro shader unavailable');}
    return s;
  }
  let frame=0;
  function fallback(){cancelAnimationFrame(frame);panel.classList.remove('wind-ready');canvas.remove();}
  async function start(){
    await Promise.all(images.map(i=>i.decode?i.decode():new Promise((resolve,reject)=>{if(i.complete&&i.naturalWidth)resolve();else{i.addEventListener('load',resolve,{once:true});i.addEventListener('error',reject,{once:true});}})));
    if(opening.hidden||motion.matches)return;
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Live intro link failed');
    gl.useProgram(program);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    images.forEach((img,i)=>{
      const tex=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program,i===0?'reimu':'marisa'),i);
    });
    const time=gl.getUniformLocation(program,'time');
    const startTime=performance.now();let last=-100;
    function draw(now){
      if(opening.hidden||motion.matches||document.body.classList.contains('no-motion')){fallback();return;}
      if(!document.hidden&&now-last>=32){
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform1f(time,((now-startTime)/1000)%3600);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);last=now;
      }
      frame=requestAnimationFrame(draw);
    }
    // Only replace the existing layers after a successful first render.
    gl.viewport(0,0,canvas.width,canvas.height);gl.uniform1f(time,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Live intro rendering failed');
    panel.insertBefore(canvas,panel.querySelector('.floating-apple'));
    panel.classList.add('wind-ready');
    frame=requestAnimationFrame(draw);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();},{once:true});
  }
  start().catch(fallback);
})();