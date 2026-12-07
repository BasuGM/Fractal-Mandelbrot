export const vertexSource = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;
// A zero count means the orbit did not escape within the supplied budget.
export const mandelbrotKernel = `
vec2 escapeTime(vec2 c,int budget){
  float x=c.x-0.25;
  float y2=c.y*c.y;
  float q=x*x+y2;
  if(q*(q+x)<0.25*y2-1e-7 || dot(c+vec2(1,0),c+vec2(1,0))<0.0625-1e-7)
    return vec2(0.0);
  vec2 z=vec2(0);
  for(int n=1;n<=budget;++n){
    z=vec2(z.x*z.x-z.y*z.y,2.0*z.x*z.y)+c;
    float norm=dot(z,z);
    if(norm>4.0) return vec2(float(n),float(n)+1.0-log2(0.5*log(norm)));
  }
  return vec2(0.0);
}`;

const perturbation = (nextReference: string) => `
vec2 multiplyComplex(vec2 a,vec2 b){
  return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);
}
vec2 escapePerturbed(vec2 delta,int budget){
  vec2 z=vec2(0), orbit=vec2(0);
  int step=0;
  for(int n=1;n<=budget;++n){
    z=multiplyComplex(2.0*orbit+z,z)+delta;
    ${nextReference}
    vec2 point=orbit+z;
    float norm=dot(point,point);
    if(norm>4.0) return vec2(float(n),float(n)+1.0-log2(0.5*log(norm)));
    if(norm<dot(z,z)){
      z=point;
      step=0;
      orbit=vec2(0);
    }
  }
  return vec2(0);
}`;

// The orbit at c = i is exact: 0, i, -1+i, -i, -1+i, -i, ...
export const perturbationKernel = perturbation(`
  ++step;
  orbit=(step & 1)==0 ? vec2(-1,1) : vec2(0,step==1 ? 1 : -1);
`);

const galleryPerturbation =
  `
uniform vec2 referenceOrbit[34];
uniform int repeatStart,referenceLength;
` +
  perturbation(`
  step=step+1==referenceLength ? repeatStart : step+1;
  orbit=referenceOrbit[step];
`);

const fragmentHeader = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 center,resolution;
uniform float span,frequency,offset;
uniform int budget,stopCount;
uniform vec3 stops[16],interior;
out vec4 color;
`;

const paletteColor = `
vec3 paletteColor(vec2 result,float shift){
 if(result.x==0.0) return interior;
 float index=fract(log2(1.0+max(0.0,result.y-shift))*frequency+offset)*float(stopCount);
 int i=min(int(index),stopCount-1);
 return mix(stops[i],stops[(i+1)%stopCount],fract(index));
}`;

export const fragmentSource = `${fragmentHeader}
${mandelbrotKernel}
${paletteColor}
void main(){
 vec2 delta=(gl_FragCoord.xy-resolution*0.5)*(span/resolution.x);
 color=vec4(paletteColor(escapeTime(center+delta,budget),0.0),1.0);
}`;

export function zoomFragment(allowIntro: boolean, useGalleryOrbit: boolean) {
  return `${fragmentHeader}
uniform vec2 rotation,nextRotation,focalOffset,parameterOffset;
uniform float escapeShift,nextSpan,nextEscapeShift,blend;
${allowIntro ? "uniform float precisionMix;" : ""}
${useGalleryOrbit ? galleryPerturbation : perturbationKernel}
${allowIntro ? mandelbrotKernel : ""}
${paletteColor}
vec3 sampleSection(vec2 point,float width,float shift){
 return paletteColor(escapePerturbed(parameterOffset+point*width,budget+int(ceil(shift))),shift);
}
void main(){
 vec2 point=(gl_FragCoord.xy-resolution*0.5-focalOffset*min(resolution.x,resolution.y))/resolution.x;
 vec2 oriented=multiplyComplex(point,rotation);
 ${
   allowIntro
     ? `
 if(precisionMix<1.0){
   vec3 direct=paletteColor(escapeTime(center+oriented*span,budget),0.0);
   if(precisionMix>0.0) direct=mix(direct,sampleSection(oriented,span,escapeShift),precisionMix);
   color=vec4(direct,1.0);
   return;
 }
 `
     : ""
 }
 vec3 current=sampleSection(oriented,span,escapeShift);
 if(blend>0.0){
   vec3 next=sampleSection(multiplyComplex(point,nextRotation),nextSpan,nextEscapeShift);
   current=mix(current,next,blend);
 }
 color=vec4(current,1.0);
}`;
}
