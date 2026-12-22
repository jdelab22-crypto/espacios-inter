// Lo que se mueve en las maquetas: jugadores (entrenamiento en la sede, partido en el estadio), público en las
// sillas, luces de las torres y balón. Todo instanciado (una sola llamada de dibujo por grupo) y con luz propia:
// "noche" es un uniforme compartido ({ value: 0 a 1 }) que pasa la escena de día a partido de noche.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const azarDe = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const color = (c) => { const k = new THREE.Color(c); return k.convertLinearToSRGB(), [k.r, k.g, k.b]; };
// una pieza del cuerpo: caja con su parte (0 camiseta, 1 pantaloneta, 2 piel, 3 medias) y qué se mueve al correr
function pieza(w, h, d, x, y, z, parte, mueve = 0) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  g.setAttribute('parte', new THREE.BufferAttribute(new Float32Array(n).fill(parte), 1));
  g.setAttribute('mueve', new THREE.BufferAttribute(new Float32Array(n).fill(mueve), 1));
  return g;
}
const LUZ = `
  vec3 iluminar(vec3 c, vec3 n, float noche) {
    float dia = 0.62 + 0.42 * max(0.0, dot(n, normalize(vec3(-0.45, 0.8, 0.35))));
    float nocturna = 0.66 + 0.4 * max(0.0, n.y) + 0.12 * abs(n.x);
    return c * mix(dia, nocturna, noche);
  }`;

// ---------- jugadores
export function crearJugadores(escena, { cuantos, noche = { value: 0 }, escala = 1.25, altura = 0.2, uniforme }) {
  const cuerpo = mergeGeometries([
    pieza(0.5, 0.62, 0.28, 0, 1.18, 0, 0), pieza(0.46, 0.3, 0.3, 0, 0.78, 0, 1), pieza(0.24, 0.27, 0.25, 0, 1.68, 0, 2),
    pieza(0.17, 0.66, 0.19, -0.13, 0.35, 0, 3, 1), pieza(0.17, 0.66, 0.19, 0.13, 0.35, 0, 3, -1),
    pieza(0.12, 0.56, 0.14, -0.33, 1.16, 0, 2, -0.7), pieza(0.12, 0.56, 0.14, 0.33, 1.16, 0, 2, 0.7),
  ]);
  const geo = new THREE.InstancedBufferGeometry().copy(cuerpo); geo.instanceCount = cuantos;
  const lugar = new THREE.InstancedBufferAttribute(new Float32Array(cuantos * 4), 4), marcha = new THREE.InstancedBufferAttribute(new Float32Array(cuantos * 2), 2);
  const cam = new Float32Array(cuantos * 3), pan = new Float32Array(cuantos * 3), piel = new Float32Array(cuantos * 3), azar = azarDe(91);
  const pieles = ['#c98f68', '#8a5636', '#e0ae88', '#6b4127'];
  for (let i = 0; i < cuantos; i++) {
    const [a, b] = uniforme(i); cam.set(color(a), i * 3); pan.set(color(b), i * 3); piel.set(color(pieles[(azar() * 4) | 0]), i * 3);
  }
  lugar.setUsage(THREE.DynamicDrawUsage); marcha.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('lugar', lugar); geo.setAttribute('marcha', marcha);
  geo.setAttribute('cam', new THREE.InstancedBufferAttribute(cam, 3)); geo.setAttribute('pan', new THREE.InstancedBufferAttribute(pan, 3)); geo.setAttribute('piel', new THREE.InstancedBufferAttribute(piel, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNoche: noche, uEsc: { value: escala }, uAlt: { value: altura } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 lugar; attribute vec2 marcha; attribute vec3 cam, pan, piel; attribute float parte, mueve;
      uniform float uEsc, uAlt; varying vec3 vC, vN;
      void main() {
        vec3 p = position; float eje = abs(mueve) > 0.9 ? 0.72 : 1.42;
        float a = mueve * sin(marcha.x) * marcha.y * 0.95, s = sin(a), c = cos(a);
        if (mueve != 0.0) { vec2 q = vec2(p.y - eje, p.z); p.y = eje + q.x * c - q.y * s; p.z = q.x * s + q.y * c; }
        p.y += abs(cos(marcha.x)) * 0.07 * marcha.y;
        p.z += (p.y - 0.7) * 0.12 * marcha.y; // inclinado hacia adelante al correr
        float sg = sin(lugar.w), cg = cos(lugar.w);
        vec3 g = vec3(p.x * cg + p.z * sg, p.y, -p.x * sg + p.z * cg) * uEsc;
        vN = vec3(normal.x * cg + normal.z * sg, normal.y, -normal.x * sg + normal.z * cg);
        vC = parte < 0.5 ? cam : parte < 1.5 ? pan : parte < 2.5 ? piel : mix(cam, pan, 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(g + vec3(lugar.x, uAlt + lugar.y, lugar.z), 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uNoche; varying vec3 vC, vN; ${LUZ}
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(iluminar(vC, normalize(vN), uNoche), 1.0);
      }`,
  });
  const malla = new THREE.Mesh(geo, mat); malla.frustumCulled = false;
  // sombra redonda bajo cada uno
  const disco = new THREE.InstancedBufferGeometry().copy(new THREE.CircleGeometry(0.62, 14).rotateX(-Math.PI / 2)); disco.instanceCount = cuantos; disco.setAttribute('lugar', lugar);
  const sombra = new THREE.Mesh(disco, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uEsc: { value: escala }, uAlt: { value: altura } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 lugar; uniform float uEsc, uAlt; varying float vR;
      void main() { vR = length(position.xz) / 0.62; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uEsc + vec3(lugar.x + 0.25, uAlt + 0.04, lugar.z - 0.15), 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vR; void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(0.02, 0.05, 0.02, 0.42 * (1.0 - vR * vR)); }`,
  }));
  sombra.frustumCulled = false; sombra.renderOrder = 1;
  const grupo = new THREE.Group(); grupo.add(malla, sombra); malla.userData = sombra.userData = { sinFoto: true, sinProfundidad: true };
  escena.add(grupo);
  const est = Array.from({ length: cuantos }, () => ({ x: null, z: 0, giro: azar() * 6.28, fase: azar() * 6 }));
  return {
    grupo, est,
    // lleva al jugador i hacia (x, z); la carrera y el giro salen de cuánto se movió
    mover(i, x, z, dt, mirar = null) {
      const e = est[i]; if (e.x === null) { e.x = x; e.z = z; }
      const dx = x - e.x, dz = z - e.z, vel = dt > 0 ? Math.hypot(dx, dz) / dt : 0; e.x = x; e.z = z;
      const corre = Math.min(1, vel / 4.2);
      const meta = vel > 0.35 ? Math.atan2(dx, dz) : mirar ? Math.atan2(mirar.x - x, mirar.z - z) : e.giro;
      e.giro += Math.atan2(Math.sin(meta - e.giro), Math.cos(meta - e.giro)) * Math.min(1, dt * 7);
      e.fase += dt * (4 + corre * 8);
      lugar.setXYZW(i, x, 0, z, e.giro); marcha.setXY(i, e.fase, corre);
    },
    listo() { lugar.needsUpdate = marcha.needsUpdate = true; },
  };
}
export function crearBalon(escena, r = 0.24) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); b.userData = { sinFoto: true, sinProfundidad: true };
  escena.add(b); return b;
}

// un partido: el balón va de un lado a otro por pases y cada quien guarda su puesto, corriéndose hacia la jugada.
// ejes: u a lo largo de la cancha y v a lo ancho; aMundo(u, v) → [x, z]
const PUESTOS = [[-0.93, 0], [-0.62, -0.62], [-0.68, -0.2], [-0.68, 0.22], [-0.6, 0.64], [-0.34, -0.34], [-0.4, 0.05], [-0.32, 0.42], [-0.04, -0.6], [0.04, 0.02], [-0.06, 0.62]];
export function partido({ jugadores, balon, desde = 0, largo, ancho, aMundo, altura = 0.2, semilla = 5 }) {
  const azar = azarDe(semilla), L = largo / 2, A = ancho / 2, n = 22;
  const pos = Array.from({ length: n }, (_, i) => { const s = i < 11 ? 1 : -1, [u, v] = PUESTOS[i % 11]; return { u: u * s * L, v: v * s * A, fu: azar() * 6, fv: azar() * 6 }; });
  let dueño = 6, desdeP = { u: 0, v: 0 }, t0 = 0, dura = 1, b = { u: 0, v: 0, h: 0 }, alto = 0;
  return (t, dt) => {
    let k = (t - t0) / dura;
    if (k >= 1.35 || !t0) { // recibió y la aguantó un momento: otro pase
      desdeP = { u: b.u, v: b.v }; const lado = azar() < 0.72 ? (dueño < 11 ? 0 : 11) : (dueño < 11 ? 11 : 0);
      let otro; do otro = lado + ((azar() * 11) | 0); while (otro === dueño || (otro % 11 === 0 && azar() < 0.8)); dueño = otro;
      const d = Math.hypot(pos[dueño].u - b.u, pos[dueño].v - b.v); t0 = t; dura = 0.7 + d / 19; alto = d > 24 ? d * 0.13 : 0; k = 0;
    }
    const e = Math.min(1, k);
    b.u = desdeP.u + (pos[dueño].u - desdeP.u) * e; b.v = desdeP.v + (pos[dueño].v - desdeP.v) * e; b.h = Math.sin(Math.PI * e) * alto;
    const [bx, bz] = aMundo(b.u, b.v), mira = { x: bx, z: bz };
    pos.forEach((p, i) => {
      const s = i < 11 ? 1 : -1, [pu, pv] = PUESTOS[i % 11], arquero = i % 11 === 0, tira = arquero ? 0.03 : 0.42;
      let mu = pu * s * L + b.u * tira + Math.sin(t * 0.31 + p.fu) * (arquero ? 0.6 : 4), mv = pv * s * A + b.v * (arquero ? 0.1 : 0.26) + Math.cos(t * 0.27 + p.fv) * (arquero ? 1 : 4);
      const d = Math.hypot(b.u - p.u, b.v - p.v); if (!arquero && i !== dueño && d < 9) { mu = b.u - s * 1.6; mv = b.v + (i % 3 - 1) * 1.6; } // presiona al que la tiene
      mu = Math.max(-L, Math.min(L, mu)); mv = Math.max(-A, Math.min(A, mv));
      const q = Math.hypot(mu - p.u, mv - p.v), paso = Math.min(q, Math.min(7, q * 0.9) * dt); if (q > 0.01) { p.u += (mu - p.u) / q * paso; p.v += (mv - p.v) / q * paso; }
      const [x, z] = aMundo(p.u, p.v); jugadores.mover(desde + i, x, z, dt, mira);
    });
    balon.position.set(bx, altura + 0.26 + b.h, bz);
  };
}
// trote alrededor de un circuito de conos (elipse) en grupo
export function circuito({ jugadores, desde, cuantos, cx, cz, rx, rz, vel = 3.4 }) {
  const w = vel / ((rx + rz) / 2);
  return (t, dt) => { for (let i = 0; i < cuantos; i++) { const a = t * w + (i / cuantos) * Math.PI * 1.1 + Math.sin(i * 7) * 0.05, k = 1 + Math.sin(i * 13) * 0.05; jugadores.mover(desde + i, cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k, dt); } };
}
// rondo: un círculo quieto que se pasa el balón, con dos en la mitad
export function rondo({ jugadores, balon, desde, cx, cz, r = 6, n = 9, altura = 0.2, semilla = 3 }) {
  const azar = azarDe(semilla), P = Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * 6.283) * r, cz + Math.sin(i / n * 6.283) * r]);
  let a = 0, b = 3, t0 = 0; const m = [{ x: cx, z: cz }, { x: cx + 1, z: cz - 1 }];
  return (t, dt) => {
    let k = (t - t0) / 0.75; if (k > 1.25 || !t0) { a = b; do b = (azar() * n) | 0; while (b === a); t0 = t; k = 0; }
    const e = Math.min(1, k), bx = P[a][0] + (P[b][0] - P[a][0]) * e, bz = P[a][1] + (P[b][1] - P[a][1]) * e, mira = { x: bx, z: bz };
    balon.position.set(bx, altura + 0.26, bz);
    P.forEach(([x, z], i) => jugadores.mover(desde + i, x, z, dt, mira));
    m.forEach((q, j) => { const mx = cx + (bx - cx) * 0.45 + j * 1.4, mz = cz + (bz - cz) * 0.45 - j; q.x += (mx - q.x) * Math.min(1, dt * 2.2); q.z += (mz - q.z) * Math.min(1, dt * 2.2); jugadores.mover(desde + n + j, q.x, q.z, dt, mira); });
  };
}

// ---------- público: una persona por silla ocupada, que brinca y hace la ola
export function crearPublico(escena, sillas, { noche, lleno = 0.8 }) {
  const cuerpo = mergeGeometries([pieza(0.42, 0.62, 0.3, 0, 0.86, 0, 0), pieza(0.36, 0.42, 0.4, 0, 0.4, -0.1, 1), pieza(0.22, 0.25, 0.23, 0, 1.33, 0, 2), pieza(0.09, 0.5, 0.1, -0.26, 1.2, -0.04, 0, 1), pieza(0.09, 0.5, 0.1, 0.26, 1.2, -0.04, 0, 1)]);
  const azar = azarDe(33), gente = sillas.filter(() => azar() < lleno), n = gente.length;
  const geo = new THREE.InstancedBufferGeometry().copy(cuerpo); geo.instanceCount = n;
  const lugar = new Float32Array(n * 4), dato = new Float32Array(n * 2), cam = new Float32Array(n * 3), piel = new Float32Array(n * 3), eje = new THREE.Vector3();
  const ropa = ['#121212', '#121212', '#121212', '#1d1b19', '#e9cea9', '#e9cea9', '#f0ede6', '#f0ede6', '#4b4f57', '#7a1f2b', '#2d3e55'], pieles = ['#c98f68', '#8a5636', '#e0ae88', '#a86f4a'];
  gente.forEach((s, i) => {
    eje.set(0, 0, 1).applyQuaternion(s.q);
    lugar.set([s.pos.x, s.pos.y, s.pos.z, Math.atan2(eje.x, eje.z)], i * 4); dato.set([azar(), Math.atan2(s.pos.z, s.pos.x)], i * 2);
    cam.set(color(ropa[(azar() * ropa.length) | 0]), i * 3); piel.set(color(pieles[(azar() * 4) | 0]), i * 3);
  });
  for (const [k, a, t] of [['lugar', lugar, 4], ['dato', dato, 2], ['cam', cam, 3], ['piel', piel, 3]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, t));
  const u = { uNoche: noche, uT: { value: 0 }, uLlega: { value: 0 } };
  const malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 lugar; attribute vec2 dato; attribute vec3 cam, piel; attribute float parte, mueve; uniform float uT, uLlega; varying vec3 vC, vN;
      void main() {
        float esta = smoothstep(dato.x * 0.75, dato.x * 0.75 + 0.25, uLlega);
        float ola = pow(max(0.0, cos(dato.y - uT * 0.9)), 24.0), brinca = abs(sin(uT * (4.2 + dato.x) + dato.x * 40.0)) * step(0.62, dato.x);
        vec3 p = position; float sube = max(ola, brinca * 0.35);
        if (mueve > 0.5) p.y += 0.42 * sube;
        p.y += 0.42 * ola + 0.16 * brinca; p *= esta;
        float s = sin(lugar.w), c = cos(lugar.w);
        vec3 g = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
        vN = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
        vC = parte < 0.5 ? cam : parte < 1.5 ? vec3(0.16, 0.18, 0.23) : piel;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(g + lugar.xyz, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uNoche; varying vec3 vC, vN; ${LUZ}
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(iluminar(vC, normalize(vN), uNoche) * mix(1.0, 0.8, uNoche), 1.0);
      }`,
  }));
  malla.frustumCulled = false; malla.visible = false; malla.userData = { sinFoto: true, sinProfundidad: true }; escena.add(malla);
  return { malla, u, cuantos: n };
}

// ---------- luces de las torres: resplandor en la cabeza y haz hacia la cancha (solo de noche)
export function crearHaz(escena, desde, hacia, noche) {
  const v = hacia.clone().sub(desde), largo = v.length() * 0.92;
  const g = new THREE.ConeGeometry(17, largo, 28, 1, true); g.translate(0, -largo / 2, 0);
  const haz = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNoche: noche, uL: { value: largo } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying float vK; varying vec3 vN, vV; uniform float uL;
      void main() { vK = -position.y / uL; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vK; varying vec3 vN, vV; uniform float uNoche;
      void main() {
        #include <logdepthbuf_fragment>
        float canto = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * canto * pow(1.0 - vK, 2.2) * 0.2 * uNoche, 1.0); }`,
  }));
  haz.position.copy(desde); haz.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.normalize());
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(240,246,255,.75)'); r.addColorStop(0.5, 'rgba(200,220,255,.16)'); r.addColorStop(1, 'rgba(200,220,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128);
  const brillo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
  brillo.position.copy(desde); brillo.scale.setScalar(24);
  haz.userData = brillo.userData = { sinFoto: true, sinProfundidad: true }; haz.renderOrder = 9; brillo.renderOrder = 10;
  haz.visible = brillo.visible = false; escena.add(haz, brillo);
  return () => { const n = noche.value; haz.visible = brillo.visible = n > 0.01; brillo.material.opacity = n; };
}
