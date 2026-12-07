export const vertexSource = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;
// A zero count means the orbit did not escape within the supplied budget.
export const mandelbrotKernel = `
vec2 escapeTime(vec2 c,int budget){
  vec2 z=vec2(0);
  for(int n=1;n<=budget;++n){
    z=vec2(z.x*z.x-z.y*z.y,2.0*z.x*z.y)+c;
    float norm=dot(z,z);
    if(norm>4.0) return vec2(float(n),float(n)+1.0-log2(0.5*log(norm)));
  }
  return vec2(0.0);
}`;
export const fragmentSource = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 center,resolution;
uniform float span,frequency,offset;
uniform int budget,stopCount;
uniform vec3 stops[16],interior;
out vec4 color;
${mandelbrotKernel}
void main(){
 vec2 c=center+(gl_FragCoord.xy-resolution*0.5)*(span/resolution.x);
 vec2 result=escapeTime(c,budget);
 if(result.x==0.0){color=vec4(interior,1);return;}
 float index=fract(log2(1.0+result.y)*frequency+offset)*float(stopCount);
 int i=min(int(index),stopCount-1);
 color=vec4(mix(stops[i],stops[(i+1)%stopCount],fract(index)),1.0);
}`;
