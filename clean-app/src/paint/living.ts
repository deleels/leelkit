import type { Crop, SceneArt } from './scenes';

const TRAIL = 14;
const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';

// The sky moves along the strokes: two copies of the picture slide along the flow and fade into
// each other, so the paint keeps moving and never smears. The pointer pushes the paint aside, and
// light from the pointer shows the relief of the strokes.
const FRAGMENT = `
precision mediump float;
varying vec2 v;
uniform sampler2D art;
uniform sampler2D regions;
uniform vec4 crop;
uniform vec2 sun;
uniform vec2 px;
uniform float aspect;
uniform float time;
uniform vec3 light;
uniform vec4 trail[${TRAIL}];
float lum(vec2 q){return dot(texture2D(art,q).rgb,vec3(.3,.59,.11));}
void main(){
  vec2 uv=crop.xy+v*crop.zw;
  vec2 k=vec2(aspect,1.);
  vec2 push=vec2(0.);
  for(int i=0;i<${TRAIL};i++){vec2 d=(uv-trail[i].xy)*k;push+=trail[i].zw*exp(-dot(d,d)*260.);}
  float m=length(push);
  if(m>.05)push*=.05/m;
  uv-=push;
  vec3 r=texture2D(regions,uv).rgb;
  vec2 at=uv;
  at.x+=sin(uv.y*95.+time*1.1+sin(uv.x*17.+time*.35)*2.)*.0017*r.g;
  at.y+=sin(uv.x*46.-time*.8)*.0011*r.g;
  vec3 c=texture2D(art,at).rgb;
  if(r.r>.5){
    vec2 d=(uv-sun)*k;
    float far=length(d);
    vec2 flow=vec2(-d.y,d.x)/max(far,.03);
    flow=normalize(flow+.45*vec2(sin(uv.y*21.+time*.12),cos(uv.x*15.-time*.1)));
    float reach=mix(.026,.012,r.b)*smoothstep(0.,.05,far);
    float p=time*.075+.25*sin(uv.x*7.+uv.y*5.);
    float a=fract(p);
    float b=fract(p+.5);
    vec2 qa=uv-flow*(a-.5)*reach/k;
    vec2 qb=uv-flow*(b-.5)*reach/k;
    vec3 ra=texture2D(regions,qa).rgb;
    vec3 rb=texture2D(regions,qb).rgb;
    vec3 ca=ra.r>.5&&abs(ra.b-r.b)<.5?texture2D(art,qa).rgb:c;
    vec3 cb=rb.r>.5&&abs(rb.b-r.b)<.5?texture2D(art,qb).rgb:c;
    c=mix(ca,cb,abs(a*2.-1.));
  }
  vec2 dl=(uv-light.xy)*k;
  float near=light.z*exp(-dot(dl,dl)*22.);
  if(near>.01){
    vec2 g=vec2(lum(at+vec2(px.x,0.))-lum(at-vec2(px.x,0.)),lum(at+vec2(0.,px.y))-lum(at-vec2(0.,px.y)));
    c+=near*(dot(g,-normalize(dl+.0001))*1.1+.035);
  }
  gl_FragColor=vec4(c,1.);
}`;

export interface Living {
  setPicture(art: HTMLImageElement, regions: HTMLImageElement, scene: SceneArt): void;
  resize(width: number, height: number, crop: Crop): void;
  /** Pointer position in shares of the canvas. */
  point(x: number, y: number): void;
  leave(): void;
  draw(now: number): void;
  destroy(): void;
}

/** A moving copy of a painting, or null when the browser has no fast graphics. */
export function createLiving(canvas: HTMLCanvasElement): Living | null {
  const gl = canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true, antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const where = { crop: u('crop'), sun: u('sun'), px: u('px'), aspect: u('aspect'), time: u('time'), light: u('light'), trail: u('trail') };
  const textures = ['art', 'regions'].map((name, unit) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.uniform1i(u(name), unit);
    return texture;
  });

  let crop: Crop = { x: 0, y: 0, w: 1, h: 1 };
  let ready = false;
  const marks = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, dx: 0, dy: 0 }));
  let mark = 0;
  let last: [number, number] | null = null;
  const light = { x: 0.5, y: 0.5, on: 0, want: 0 };
  const data = new Float32Array(TRAIL * 4);

  return {
    setPicture(art, regions, scene) {
      [art, regions].forEach((image, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      });
      gl.uniform2f(where.sun, scene.sun[0], scene.sun[1]);
      gl.uniform1f(where.aspect, scene.aspect);
      gl.uniform2f(where.px, 1.5 / art.naturalWidth, 1.5 / art.naturalHeight);
      ready = true;
    },
    resize(width, height, next) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      crop = next;
      gl.uniform4f(where.crop, crop.x, crop.y, crop.w, crop.h);
    },
    point(x, y) {
      const to: [number, number] = [crop.x + x * crop.w, crop.y + y * crop.h];
      if (last) {
        const dx = to[0] - last[0];
        const dy = to[1] - last[1];
        if (Math.hypot(dx, dy) < 0.004) return;
        marks[mark] = { x: to[0], y: to[1], dx: dx * 0.9, dy: dy * 0.9 };
        mark = (mark + 1) % TRAIL;
      }
      last = to;
      light.x = to[0];
      light.y = to[1];
      light.want = 1;
    },
    leave() {
      last = null;
      light.want = 0;
    },
    draw(now) {
      if (!ready) return;
      light.on += (light.want - light.on) * 0.08;
      marks.forEach((m, i) => {
        // The paint creeps back after the pointer has passed.
        m.dx *= 0.972;
        m.dy *= 0.972;
        data.set([m.x, m.y, m.dx, m.dy], i * 4);
      });
      gl.uniform4fv(where.trail, data);
      gl.uniform3f(where.light, light.x, light.y, light.on);
      gl.uniform1f(where.time, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
