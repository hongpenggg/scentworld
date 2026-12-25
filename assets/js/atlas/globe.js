// The Earth, the sun, and the plumes. Everything three.js lives here; loaded only when WebGL exists.
import * as T from '../../vendor/three.bundle.js';
import { paintEarth, lineVertices, toVector } from './geo.js';
import { LAYERS } from './glyphs.js';

const FOV = 30;
const MIN_DIST = 1.22;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

const NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;

const EARTH_VS = `varying vec2 vUv;varying vec3 vN;varying vec3 vW;
void main(){vUv=uv;vN=normalize(position);vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const EARTH_FS = `uniform sampler2D map;uniform vec3 sun;varying vec2 vUv;varying vec3 vN;varying vec3 vW;
void main(){
 vec3 base=texture2D(map,vUv).rgb;float l=dot(vN,sun);
 float day=smoothstep(-.1,.18,l);
 vec3 night=base*.52+vec3(.008,.016,.04);
 vec3 lit=base*(.9+.28*clamp(l,0.,1.));
 vec3 c=mix(night,lit,day);
 c+=vec3(.22,.11,.05)*exp(-pow((l-.02)/.09,2.))*.5;
 float rim=pow(1.-max(dot(vN,normalize(cameraPosition-vW)),0.),3.);
 c+=vec3(.16,.42,.72)*rim*(.3+.45*day);
 gl_FragColor=vec4(c,1.);}`;

const LINE_VS = `uniform vec3 sun;varying float vDay;
void main(){vDay=smoothstep(-.1,.18,dot(normalize(position),sun));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const LINE_FS = `uniform float alpha;varying float vDay;
void main(){gl_FragColor=vec4(.74,.85,.93,alpha*(.45+.55*vDay));}`;

const SKY_VS = `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SKY_FS = `uniform vec3 sun;varying vec3 vW;
void main(){
 vec3 ray=normalize(vW-cameraPosition);float d=length(cross(cameraPosition,ray));
 float glow=exp(-max(d-1.,0.)*22.)*step(.985,d);
 float side=smoothstep(-.5,.6,dot(normalize(cameraPosition+ray*dot(-cameraPosition,ray)),sun));
 vec3 c=mix(vec3(.12,.27,.52),vec3(.28,.58,.9),side);
 gl_FragColor=vec4(c,glow*(.28+.42*side));}`;

const STAR_VS = `attribute float a;uniform float ratio;varying float vA;
void main(){vA=a;gl_PointSize=(1.+a*1.4)*ratio;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const STAR_FS = `varying float vA;void main(){vec2 p=gl_PointCoord-.5;if(dot(p,p)>.25)discard;gl_FragColor=vec4(.66,.74,.8,.15+vA*.45);}`;

const ANCHOR = `
attribute vec3 iPos;attribute vec2 iOffset;
uniform vec3 camDir;uniform float horizon;uniform vec2 viewport;
vec2 anchor(){vec4 c=projectionMatrix*viewMatrix*vec4(iPos*1.001,1.);return c.xy/c.w*viewport*.5+iOffset;}
float facing(){return smoothstep(horizon-.015,horizon+.09,dot(iPos,camDir));}
`;

const PLUME_VS = `${ANCHOR}
attribute vec3 iColor;attribute vec3 iTip;attribute vec3 iShape;attribute float iSeed;
varying vec2 vUv;varying vec3 vColor;varying vec3 vTip;varying float vAlpha;varying float vSeed;
void main(){
 vec2 nv=(viewMatrix*vec4(iPos,0.)).xy;
 vec2 up=normalize(vec2(0.,1.)+nv*.9);vec2 side=vec2(up.y,-up.x);
 vec2 p=anchor()+side*position.x*iShape.y+up*position.y*iShape.x;
 vUv=position.xy;vColor=iColor;vTip=iTip;vSeed=iSeed;vAlpha=iShape.z*facing();
 gl_Position=vAlpha<.004?vec4(2.,2.,2.,1.):vec4(p/(viewport*.5),0.,1.);}`;
const PLUME_FS = `uniform float time;uniform float dim;varying vec2 vUv;varying vec3 vColor;varying vec3 vTip;varying float vAlpha;varying float vSeed;
${NOISE}
void main(){
 float x=vUv.x,y=vUv.y,t=time+vSeed*7.;
 float drift=(noise(vec2(vSeed*9.,y*2.6-t*.34))-.5)*.62*y;
 float a=sin(y*7.5-t*1.15+vSeed*6.)*.085*y+drift;
 float b=sin(y*5.2-t*.8+vSeed*11.+2.4)*.19*y+drift*.6;
 float w=.028+.13*pow(y,1.25);
 float s=exp(-pow((x-a)/w,2.));
 float s2=exp(-pow((x-b)/(w*.55),2.))*.7;
 float haze=exp(-pow((x-drift)/(w*2.3),2.))*.32;
 float curl=noise(vec2(x*9.+vSeed*13.,y*6.-t*.9))*.65+noise(vec2(x*19.,y*13.-t*1.5))*.35;
 float body=(s+s2+haze)*(.45+1.05*curl);
 float env=smoothstep(0.,.07,y)*(1.-smoothstep(.38,.98,y));
 float alpha=clamp(body*env*vAlpha*dim,0.,1.);
 if(alpha<.006)discard;
 vec3 c=mix(vColor,vTip,smoothstep(.3,.85,y));
 c=mix(c,vec3(1.),s*(1.-y)*(1.-y)*.3);
 gl_FragColor=vec4(c*alpha,alpha*.85);}`;

const BASE_VS = `${ANCHOR}
attribute vec3 iColor;attribute vec3 iBase;
varying vec2 vUv;varying vec3 vColor;varying float vAlpha;varying float vGlyph;varying float vFocus;
void main(){
 vUv=position.xy*2.;vColor=iColor;vGlyph=iBase.y;vFocus=iBase.z;vAlpha=facing();
 vec2 p=anchor()+position.xy*iBase.x*(1.+vFocus*.35);
 gl_Position=vAlpha<.004?vec4(2.,2.,2.,1.):vec4(p/(viewport*.5),0.,1.);}`;
const BASE_FS = `uniform sampler2D atlas;varying vec2 vUv;varying vec3 vColor;varying float vAlpha;varying float vGlyph;varying float vFocus;
void main(){
 float r=length(vUv);if(r>1.)discard;
 float halo=exp(-r*r*7.)*.55;
 vec2 g=vUv*1.9;
 float glyph=0.,edge=0.;
 if(abs(g.x)<1.&&abs(g.y)<1.){vec4 s=texture2D(atlas,vec2((g.x*.5+.5+vGlyph)/5.,g.y*.5+.5));glyph=s.r;edge=s.a;}
 float ring=vFocus*smoothstep(.09,.0,abs(r-.82));
 vec3 c=mix(vColor*halo,vec3(.03,.08,.15),max(edge-glyph,0.));
 c=mix(c,mix(vColor,vec3(1.),.25),glyph);
 c=mix(c,vec3(1.),ring);
 float a=clamp(max(max(halo*.7,edge),ring),0.,1.)*vAlpha;
 gl_FragColor=vec4(c*vAlpha,a);}`;

const ARC_VS = `attribute vec3 other;attribute float side;attribute float along;
uniform vec2 viewport;varying float vAlong;varying float vSide;
void main(){
 vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.);
 vec4 b=projectionMatrix*modelViewMatrix*vec4(other,1.);
 vec2 d=normalize((b.xy/b.w-a.xy/a.w)*viewport+vec2(1e-5));
 a.xy+=vec2(-d.y,d.x)*side*3./viewport*a.w;
 vAlong=along;vSide=side;gl_Position=a;}`;
const ARC_FS = `uniform float time;uniform float activeLeg;varying float vAlong;varying float vSide;
void main(){
 float leg=floor(vAlong),f=fract(vAlong);
 float on=step(abs(leg-activeLeg),.5);
 float dash=smoothstep(.2,.5,fract(f*14.-time*.9));
 float a=(1.-abs(vSide)*.55)*mix(.3,.45+.55*dash,on);
 gl_FragColor=vec4(mix(vec3(.66,.74,.8),vec3(.94,.64,.29),on),a);}`;

function glyphAtlas() {
  const cell = 64;
  const canvas = document.createElement('canvas');
  canvas.width = cell * LAYERS.length;
  canvas.height = cell;
  const g = canvas.getContext('2d');
  LAYERS.forEach((layer, i) => {
    g.save();
    g.translate(i * cell + 8, 8);
    g.scale(2, 2);
    const path = new Path2D(layer.path);
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.strokeStyle = '#000'; // alpha only: a dark keyline around the glyph
    g.stroke(path);
    g.fillStyle = '#f00'; // the red channel marks the glyph itself
    g.fill(path);
    g.restore();
  });
  return new T.CanvasTexture(canvas);
}

export function createGlobe({ canvas, geo, reducedMotion, onFrameView, onPick, onHover, onZoom, onLost }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.setClearColor(0x10233a, 1);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, 0.01, 100);
  const sun = new T.Vector3(0, 0, 1);
  const camDir = new T.Vector3(0, 0, 1);
  const shared = {
    sun: { value: sun }, camDir: { value: camDir }, horizon: { value: 0.3 },
    viewport: { value: [1, 1] }, time: { value: 0 }, ratio: { value: ratio }, dim: { value: 1 },
  };
  const material = (vertexShader, fragmentShader, extra = {}, options = {}) => new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms: { ...shared, ...extra }, ...options,
  });
  const overlayBlend = {
    transparent: true, depthTest: false, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
  };

  const maxSize = renderer.capabilities.maxTextureSize;
  const small = Math.min(window.screen.width, window.screen.height) < 700;
  const texture = new T.CanvasTexture(paintEarth(geo, Math.min(maxSize, small ? 2048 : 4096)));
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  scene.add(new T.Mesh(
    new T.SphereGeometry(1, 96, 64).rotateY(-Math.PI / 2),
    material(EARTH_VS, EARTH_FS, { map: { value: texture } }),
  ));
  for (const [lines, alpha] of [[geo.land, 0.55], [geo.borders, 0.2]]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(lineVertices(lines, 1.0007), 3));
    scene.add(new T.LineSegments(g, material(LINE_VS, LINE_FS, { alpha: { value: alpha } }, { transparent: true, depthWrite: false })));
  }
  scene.add(new T.Mesh(new T.SphereGeometry(1.3, 48, 32), material(SKY_VS, SKY_FS, {}, {
    transparent: true, depthWrite: false, side: T.BackSide,
  })));
  {
    const count = 520;
    const pos = new Float32Array(count * 3);
    const bright = new Float32Array(count);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < count; i++) {
      pos.set(toVector(Math.asin(random() * 2 - 1) / DEG, random() * 360, 40), i * 3);
      bright[i] = random() ** 3;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('a', new T.BufferAttribute(bright, 1));
    scene.add(new T.Points(g, material(STAR_VS, STAR_FS, {}, { transparent: true, depthWrite: false })));
  }

  // Two instanced meshes, one draw call each: glowing bases and plumes.
  const quad = new T.PlaneGeometry(1, 1);
  const tall = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  let plumes = null;
  let bases = null;
  let capacity = -1;
  let markers = [];
  let focusKey = null;
  const atlas = glyphAtlas();

  function instanced(source, count, specs, mat, order) {
    const g = new T.InstancedBufferGeometry();
    g.index = source.index;
    g.setAttribute('position', source.attributes.position);
    const arrays = {};
    for (const [name, itemSize] of specs) {
      arrays[name] = new T.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * itemSize), itemSize);
      arrays[name].setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, arrays[name]);
    }
    g.instanceCount = count;
    const mesh = new T.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return { mesh, arrays };
  }
  function drop(layer) {
    if (!layer) return;
    scene.remove(layer.mesh);
    layer.mesh.geometry.dispose();
    layer.mesh.material.dispose();
  }

  /** markers: {key, lat, lng, offset:[x,y], color, tip, glyph, strength, scale, seed}; colours are [r,g,b] */
  function setMarkers(list) {
    markers = list;
    for (const m of markers) m.vec = toVector(m.lat, m.lng);
    if (capacity !== list.length) {
      capacity = list.length;
      drop(plumes);
      drop(bases);
      plumes = instanced(tall, capacity, [['iPos', 3], ['iOffset', 2], ['iColor', 3], ['iTip', 3], ['iShape', 3], ['iSeed', 1]],
        material(PLUME_VS, PLUME_FS, {}, overlayBlend), 2);
      bases = instanced(quad, capacity, [['iPos', 3], ['iOffset', 2], ['iColor', 3], ['iBase', 3]],
        material(BASE_VS, BASE_FS, { atlas: { value: atlas } }, overlayBlend), 3);
    }
    updateMarkers();
  }

  const zoomScale = () => clamp(1.38 - (dist - MIN_DIST) * 0.19, 0.8, 1.2) * (size.w < 600 ? 0.8 : 1);
  function updateMarkers() {
    if (!plumes) return;
    const p = plumes.arrays;
    const b = bases.arrays;
    const zoom = zoomScale();
    // Many plumes on screen at once are drawn smaller and thinner, so they read as smoke, not glare.
    const crowd = clamp(Math.sqrt(90 / Math.max(1, markers.length)), 0.55, 1);
    const calm = crowd + (1 - crowd) * clamp((2.8 - dist) / 1.2, 0, 1);
    markers.forEach((m, i) => {
      const focused = m.key === focusKey ? 1 : 0;
      const s = m.strength;
      m.height = (20 + s * 27) * m.scale * zoom * (0.25 + 0.75 * calm);
      p.iPos.array.set(m.vec, i * 3);
      p.iOffset.array.set(m.offset, i * 2);
      p.iColor.array.set(m.color, i * 3);
      p.iTip.array.set(m.tip, i * 3);
      p.iShape.array.set([m.height * (1 + focused * 0.25), m.height * 0.66 + 10, Math.min(1.1, (0.22 + 0.27 * s) * calm + focused * 0.4)], i * 3);
      p.iSeed.array[i] = m.seed;
      b.iPos.array.set(m.vec, i * 3);
      b.iOffset.array.set(m.offset, i * 2);
      b.iColor.array.set(m.color, i * 3);
      b.iBase.array.set([(24 + s * 3) * Math.max(0.75, m.scale) * Math.min(1, zoom) * (0.35 + 0.65 * calm), m.glyph, focused], i * 3);
    });
    for (const attr of [...Object.values(p), ...Object.values(b)]) attr.needsUpdate = true;
    invalidate();
  }

  // Arcs for the ingredient tours.
  let arc = null;
  const activeLeg = { value: 0 };
  function setArcs(stops, active = 0) {
    if (arc) {
      scene.remove(arc);
      arc.geometry.dispose();
      arc.material.dispose();
      arc = null;
    }
    activeLeg.value = active;
    shared.dim.value = stops ? 0.3 : 1;
    if (!stops || stops.length < 2) return invalidate();
    const position = [];
    const other = [];
    const side = [];
    const along = [];
    const index = [];
    const STEPS = 48;
    for (let leg = 0; leg < stops.length - 1; leg++) {
      const a = toVector(stops[leg].lat, stops[leg].lng);
      const b = toVector(stops[leg + 1].lat, stops[leg + 1].lng);
      const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
      const point = (t) => {
        const s = Math.sin(angle) || 1;
        const k1 = angle ? Math.sin((1 - t) * angle) / s : 1;
        const k2 = angle ? Math.sin(t * angle) / s : 0;
        const lift = 1.004 + Math.sin(Math.PI * t) * angle * 0.09;
        return a.map((n, i) => (n * k1 + b[i] * k2) * lift);
      };
      const start = position.length / 3;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const here = point(t);
        const before = point((i - 1) / STEPS);
        const next = i < STEPS ? point((i + 1) / STEPS) : here.map((n, k) => 2 * n - before[k]);
        for (const s of [-1, 1]) {
          position.push(...here);
          other.push(...next);
          side.push(s);
          along.push(leg + Math.min(t, 0.999));
        }
        if (i < STEPS) {
          const v = start + i * 2;
          index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('other', new T.BufferAttribute(new Float32Array(other), 3));
    g.setAttribute('side', new T.BufferAttribute(new Float32Array(side), 1));
    g.setAttribute('along', new T.BufferAttribute(new Float32Array(along), 1));
    g.setIndex(index);
    arc = new T.Mesh(g, material(ARC_VS, ARC_FS, { activeLeg }, { transparent: true, depthWrite: false, side: T.DoubleSide }));
    arc.frustumCulled = false;
    arc.renderOrder = 1;
    scene.add(arc);
    invalidate();
  }

  // Camera state: the point under the centre of the free area, and distance from the Earth's centre.
  let lat = 20;
  let lng = 0;
  let dist = 4;
  let fitDist = 4;
  let zoomedByHand = false;
  let flight = null;
  let spin = [0, 0];
  const size = { w: 1, h: 1 };
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };

  const maxDist = () => fitDist * 1.2;
  const pxPerRadian = () => size.h / 2 / Math.tan((FOV * DEG) / 2) / (dist - 1);

  function fit() {
    const free = Math.max(120, Math.min(size.w - inset.left - inset.right, size.h - inset.top - inset.bottom));
    const radius = free * (size.w < 600 ? 0.47 : 0.43);
    const angle = Math.atan((radius / (size.h / 2)) * Math.tan((FOV * DEG) / 2));
    fitDist = clamp(1 / Math.sin(angle), 2.2, 14);
  }
  function applyCamera() {
    camera.position.set(...toVector(lat, lng, dist));
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(size.w, size.h, (inset.right - inset.left) / 2, (inset.bottom - inset.top) / 2, size.w, size.h);
    camera.updateMatrixWorld();
    camDir.copy(camera.position).normalize();
    shared.horizon.value = 1 / dist;
  }
  function changed(zoomChanged) {
    applyCamera();
    if (zoomChanged) {
      onZoom?.(dist, fitDist);
      updateMarkers();
    }
    onFrameView?.();
    invalidate();
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    size.w = rect.width;
    size.h = rect.height;
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    shared.viewport.value = [size.w, size.h];
    fit();
    dist = zoomedByHand ? clamp(dist, MIN_DIST, maxDist()) : fitDist;
    changed(true);
  }
  function setInsets(next) {
    Object.assign(inset, { top: 0, right: 0, bottom: 0, left: 0 }, next);
    fit();
    if (!zoomedByHand && !flight) dist = fitDist;
    changed(true);
  }

  function orbit(dLng, dLat) {
    lng = ((((lng + dLng + 180) % 360) + 360) % 360) - 180;
    lat = clamp(lat + dLat, -82, 82);
  }
  function zoomBy(factor) {
    flight = null;
    const next = clamp(1 + (dist - 1) * factor, MIN_DIST, maxDist());
    if (next === dist) return;
    dist = next;
    zoomedByHand = true;
    changed(true);
  }
  function flyTo(target, { duration = 1100, distance } = {}) {
    spin = [0, 0];
    const to = {
      lat: clamp(target.lat, -75, 75), lng: target.lng,
      dist: clamp(distance ?? (zoomedByHand ? dist : fitDist), MIN_DIST, maxDist()),
    };
    zoomedByHand = to.dist < fitDist * 0.97;
    const turn = ((((to.lng - lng + 180) % 360) + 360) % 360) - 180;
    if (reducedMotion() || !duration) {
      flight = null;
      lat = to.lat;
      lng = to.lng;
      dist = to.dist;
      changed(true);
      return;
    }
    flight = { start: performance.now(), duration, from: { lat, lng, dist }, to, turn };
    invalidate();
  }

  // Loop: runs only while on screen; with reduced motion it draws only when something changed.
  let raf = 0;
  let dirty = true;
  let onScreen = true;
  let paused = false;
  let last = 0;
  let dead = false;
  const running = () => !dead && !paused && onScreen && !document.hidden;
  const gliding = () => Math.abs(spin[0]) > 0.5 || Math.abs(spin[1]) > 0.5;
  function invalidate() {
    dirty = true;
    schedule();
  }
  function schedule() {
    if (!raf && running()) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = clamp(last ? (now - last) / 1000 : 0.016, 0, 0.05);
    last = now;
    if (flight) {
      const p = clamp((now - flight.start) / flight.duration, 0, 1);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      lat = flight.from.lat + (flight.to.lat - flight.from.lat) * e;
      lng = ((((flight.from.lng + flight.turn * e + 180) % 360) + 360) % 360) - 180;
      dist = flight.from.dist + (flight.to.dist - flight.from.dist) * e;
      if (p === 1) flight = null;
      changed(true);
    } else if (!pointers.size && gliding()) {
      orbit(spin[0] * dt, spin[1] * dt);
      const decay = Math.exp(-dt * 4);
      spin = [spin[0] * decay, spin[1] * decay];
      changed(false);
    }
    if (!reducedMotion()) shared.time.value += dt;
    if (dirty || !reducedMotion()) {
      dirty = false;
      renderer.render(scene, camera);
    }
    if (!reducedMotion() || flight || (!pointers.size && gliding())) schedule();
  }

  /** Screen position of a point on the Earth, or null when it is on the far side. */
  const probe = new T.Vector3();
  function project(vec) {
    if (vec[0] * camDir.x + vec[1] * camDir.y + vec[2] * camDir.z < shared.horizon.value + 0.02) return null;
    probe.set(vec[0], vec[1], vec[2]).project(camera);
    return [(probe.x + 1) * 0.5 * size.w, (1 - probe.y) * 0.5 * size.h];
  }
  function pick(x, y, reach) {
    let best = null;
    let bestScore = reach;
    for (const m of markers) {
      const p = project(m.vec);
      if (!p) continue;
      const bx = p[0] + m.offset[0];
      const by = p[1] - m.offset[1];
      // The lower half of the wisp counts too, a little less than the base itself.
      const stem = Math.hypot(x - bx, y - clamp(y, by - m.height * 0.55, by));
      const score = Math.min(Math.hypot(x - bx, y - by), stem + 8);
      if (score < bestScore) {
        best = m;
        bestScore = score;
      }
    }
    return best;
  }

  // Input: drag with inertia, wheel and pinch zoom, keyboard.
  const pointers = new Map();
  let moved = 0;
  let pinch = 0;
  let lastMove = 0;
  const local = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const listeners = [];
  const listen = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    listeners.push(() => target.removeEventListener(type, fn, options));
  };
  listen(canvas, 'pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    flight = null;
    spin = [0, 0];
    lastMove = performance.now();
    if (pointers.size === 1) moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      moved = 99;
    }
  });
  listen(canvas, 'pointermove', (e) => {
    const at = local(e);
    const before = pointers.get(e.pointerId);
    if (!before) {
      const hit = pick(at[0], at[1], 22);
      canvas.style.cursor = hit ? 'pointer' : '';
      onHover?.(hit);
      return;
    }
    pointers.set(e.pointerId, at);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > 0 && pinch > 0) zoomBy(pinch / d);
      pinch = d;
      return;
    }
    const dx = at[0] - before[0];
    const dy = at[1] - before[1];
    moved += Math.abs(dx) + Math.abs(dy);
    const perPx = Math.min(0.35, 1 / DEG / pxPerRadian());
    orbit(-dx * perPx, dy * perPx);
    const now = performance.now();
    const dt = Math.max(8, now - lastMove) / 1000;
    lastMove = now;
    spin = reducedMotion() ? [0, 0] : [(-dx * perPx) / dt, (dy * perPx) / dt];
    onHover?.(null);
    changed(false);
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) return;
    if (e.type === 'pointerup' && moved < 8) {
      spin = [0, 0];
      const [x, y] = local(e);
      const hit = pick(x, y, e.pointerType === 'mouse' ? 22 : 34);
      if (hit) onPick?.(hit);
    } else if (performance.now() - lastMove > 80) spin = [0, 0];
    schedule();
  };
  listen(canvas, 'pointerup', release);
  listen(canvas, 'pointercancel', release);
  listen(canvas, 'pointerleave', () => onHover?.(null));
  listen(canvas, 'wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016));
  }, { passive: false });
  listen(canvas, 'keydown', (e) => {
    const step = clamp((dist - 1) * 6, 1, 12);
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      flight = null;
      orbit(...moves[e.key]);
      changed(false);
    } else if (e.key === '+' || e.key === '=') zoomBy(0.8);
    else if (e.key === '-' || e.key === '_') zoomBy(1.25);
    else if (e.key === 'Enter') {
      const hit = pick((size.w - inset.right + inset.left) / 2, (size.h - inset.bottom + inset.top) / 2, 90);
      if (hit) onPick?.(hit);
    }
  });
  listen(document, 'visibilitychange', () => {
    last = 0;
    invalidate();
  });
  listen(canvas, 'webglcontextlost', (e) => {
    e.preventDefault();
    dead = true;
    onLost?.();
  });
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  const watcher = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    last = 0;
    if (onScreen) invalidate();
  });
  watcher.observe(canvas);

  return {
    setMarkers, updateMarkers, setArcs, setInsets, flyTo, zoomBy, project, pxPerRadian, resize,
    setSun(point) {
      sun.set(...toVector(point.lat, point.lng));
      invalidate();
    },
    setFocus(key) {
      if (focusKey === key) return;
      focusKey = key;
      updateMarkers();
    },
    setPaused(value) {
      paused = value;
      last = 0;
      if (!value) invalidate();
    },
    start(view) {
      lat = view.lat;
      lng = view.lng;
      resize();
    },
    view: () => ({ lat, lng, dist, fitDist, width: size.w, height: size.h, inset }),
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      listeners.forEach((off) => off());
      resizer.disconnect();
      watcher.disconnect();
      drop(plumes);
      drop(bases);
      texture.dispose();
      atlas.dispose();
      renderer.dispose();
    },
  };
}
