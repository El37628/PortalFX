/** Original bundled GLSL ES 3.00 helpers. Never compiled from imported data. */
export const vertexQuad = `
  out vec2 vUv;
  void main() { vUv=uv; gl_Position=vec4(position,1.0); }
`;
export const fragmentOutput = `
  precision highp float;
  out vec4 outputColor;
  #define gl_FragColor outputColor
`;
export const shaderMath = `
  const float FX_PI = 3.141592653589793;
  float fxHash(vec2 p,float seed){
    vec3 p3=fract(vec3(p.xyx)*.1031+seed*.0001);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float fxNoise(vec2 p,float seed){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(fxHash(i,seed),fxHash(i+vec2(1,0),seed),f.x),mix(fxHash(i+vec2(0,1),seed),fxHash(i+vec2(1,1),seed),f.x),f.y);
  }
  float fxFbm(vec2 p,float seed){
    float value=0.0,weight=.5;
    for(int i=0;i<4;i++){ value+=weight*fxNoise(p,seed+float(i));p=p*2.01+vec2(17.0,9.0);weight*=.5; }
    return value;
  }
  float fxRidgeFbm(vec2 p,float seed){
    float value=0.0,weight=.5;
    for(int i=0;i<4;i++){
      float n=1.0-abs(fxNoise(p,seed+float(i))*2.0-1.0);
      value+=weight*n*n;
      p=p*2.07+vec2(11.3,23.7);
      weight*=.5;
    }
    return value;
  }
  mat2 fxRot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
  vec2 fxAspect(vec2 uv,float aspect){ return (uv-.5)*vec2(aspect,1.0); }
  float fxRing(vec2 p,float radius,float thickness){ return abs(length(p)-radius)-thickness; }
  float fxEllipse(vec2 p,vec2 radii){ return (length(p/max(radii,vec2(.0001)))-1.0)*min(radii.x,radii.y); }
  float fxRift(vec2 p,float seed){ return fxEllipse(p,vec2(.2,.5))+(fxFbm(p*10.0,seed)-.5)*.09; }
  vec3 fxPalette(float t){ return .5+.5*cos(6.2831853*(vec3(.0,.12,.2)+t)); }
  float fxEdgeMask(vec2 uv){
    vec2 d=min(uv,1.0-uv);
    return smoothstep(0.0,0.015,min(d.x,d.y));
  }
  vec2 fxWarp(vec2 uv,vec2 origin,float aspect,float strength,float seed,float time){
    vec2 p=(uv-origin)*vec2(aspect,1.0);
    float distance=max(length(p),.0001);
    float wave=sin(distance*20.0-time*3.0+fxNoise(p*8.0,seed)*2.0);
    vec2 direction=p/distance;
    return clamp(uv+direction/vec2(aspect,1.0)*wave*exp(-distance*4.0)*strength*.045,vec2(0.0),vec2(1.0));
  }
`;
export const probeFragment = `${fragmentOutput}
  uniform sampler2D source;
  uniform bool hasSource;
  uniform int stage;
  uniform float progress,amplitude,strength,aspect,seed,time;
  uniform vec2 origin;
  in vec2 vUv;
  ${shaderMath}
  void main(){
    if(stage==1){
      float distance=length(fxAspect(vUv,aspect));
      float cover=smoothstep(progress*max(aspect,1.0),progress*max(aspect,1.0)+.1,distance);
      gl_FragColor=vec4(vec3(.012,.024,.04),cover*(1.0-progress)*.65);
    }else{
      vec2 sampleUv=amplitude<=0.0?vUv:fxWarp(vUv,origin,aspect,strength*amplitude,seed,time);
      vec3 color=hasSource?texture(source,sampleUv).rgb:vec3(.012,.025,.045);
      float radius=.1+progress*.65;
      float ring=exp(-abs(fxRing(fxAspect(vUv,aspect),radius,.006))*90.0);
      color+=vec3(.15,.55,.4)*ring*amplitude*strength*.5;
      gl_FragColor=vec4(color,stage==2?1.0-progress:1.0);
    }
    #include <colorspace_fragment>
  }
`;
