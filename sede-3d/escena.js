// Maqueta 3D de la sede del Inter (three.js). Distribución según los videos de dron de julio:
// una sola línea de construcción —administrativo (escudo, toldo verde) → gimnasio (nave blanca con ventanal alto)
// → gradería "INTER BOGOTÁ"— y AL FRENTE de los edificios (hacia donde miran las fachadas) las 5 canchas, paralelas
// a los edificios y en fila hacia el frente (cada una más lejos), la primera frente al administrativo. Cada cancha
// tiene malla alta detrás de los DOS arcos. En cada malla cuelgan 11 lonas de 6 × 2,5 m, blancas con el logo en negro
// (fotos de diciembre): 8 para marcas (4 a cada lado) y al centro las 3 del club: INTER BOGOTÁ, escudo, INTER BOGOTÁ.
// Visto como el plano de Julián: el administrativo a la izquierda y las canchas a la derecha, verticales.
// Medidas APROXIMADAS: ajustar SEDE cuando haya plano.
// Coordenadas: x = oriente, y = norte, metros (P(x, y, altura)).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, crearEspacio, crearZona, crearResaltes, armar, esquinas } from '../motor.js';
import { crearJugadores, crearBalon, partido, circuito, rondo } from '../vida.js';

export const SEDE = {
  admin: { x0: 0, x1: 40, y0: -14, y1: 8, alto: 8.5 },
  gimnasio: { x0: 40, x1: 108, y0: -6, y1: 12, alto: 9.5 },
  graderia: { x0: 108, x1: 178, y0: -3, y1: 9, alto: 7 },
  // 5 canchas al frente de los edificios, paralelas a ellos (largo oriente-occidente) y en fila hacia el frente:
  // la 1 frente al administrativo y cada una más lejos
  canchas: [1, 2, 3, 4, 5].map((n, i) => ({ n, cx: 52, cy: -99 - i * 82, largo: 105, ancho: 68 })),
  // las dos mallas de cada cancha, detrás de los arcos: g = lado de la gradería (oriente), a = lado del administrativo
  lados: { a: -1, g: 1 },
  malla: { alto: 7.2, fondo: 5, tramos: 11, tramo: 6.2 }, // un tramo entre poste y poste = una lona
  valla: { ancho: 6, alto: 2.5, arriba: 7.05, club: { 4: 'inter', 5: 'escudo', 6: 'inter' } },
};

// los 11 tramos de una malla, de izquierda a derecha mirando la malla desde la cancha: k = número de valla o null si es del club
export function tramosDe(n, lado) {
  const c = SEDE.canchas[n - 1], s = SEDE.lados[lado], { fondo, tramos, tramo } = SEDE.malla; let k = 0;
  return Array.from({ length: tramos }, (_, i) => {
    const club = SEDE.valla.club[i]; if (!club) k++;
    return { cancha: n, lado, s, i, club, k: club ? null : k, id: club ? null : `valla-${n}-${lado}-${k}`, x: c.cx + s * (c.largo / 2 + fondo), y: c.cy + s * ((tramos - 1) / 2 - i) * tramo };
  });
}
export const vallasDe = (n, lado) => tramosDe(n, lado).filter((t) => t.id);

export async function crear(lienzo) {
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 16 / 9, 1, 7000);
  const controles = new OrbitControls(camara, lienzo);
  Object.assign(controles, { maxPolarAngle: Math.PI * 0.48, minDistance: 7, maxDistance: 740 });

  // ---------- cielo de la sabana: azul con nubes grandes, sol de tarde desde el suroccidente (da en las fachadas)
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 40), THREE.MathUtils.degToRad(-38));
  const domo = new THREE.Mesh(new THREE.SphereGeometry(5200, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD); float t = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(vec3(0.86, 0.90, 0.93), vec3(0.36, 0.56, 0.80), pow(t, 0.55));
        vec2 p = d.xz / (d.y + 0.16) * 1.5; float f = fbm(p), nube = smoothstep(0.46, 0.74, f) * smoothstep(0.0, 0.14, d.y);
        vec3 cn = mix(vec3(0.99), vec3(0.78, 0.82, 0.87), smoothstep(0.6, 0.95, f));
        gl_FragColor = vec4(mix(c, cn, nube * 0.9), 1.0);
      }`,
  }));
  domo.position.copy(P(90, -220, 0)); domo.renderOrder = -10; escena.add(domo);
  { // la luz del entorno sale del mismo cielo, con el suelo verde abajo
    const pm = new THREE.PMREMGenerator(renderer), e = new THREE.Scene(); e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), domo.material));
    const piso = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5d7a3c })); piso.position.y = -3; e.add(piso);
    escena.environment = pm.fromScene(e, 0.02).texture; escena.environmentIntensity = 0.62;
  }
  const sol = new THREE.DirectionalLight(0xfff0d6, 3.3);
  sol.target.position.copy(P(75, -228, 0)); sol.position.copy(dirSol).multiplyScalar(480).add(sol.target.position);
  sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -300, right: 300, top: 270, bottom: -270, near: 20, far: 1150 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.08;
  escena.add(sol, sol.target, new THREE.HemisphereLight(0xdfeaff, 0x5a6b42, 0.45));
  escena.fog = new THREE.Fog(0xd3dee6, 520, 3600);

  const azar = (() => { let s = 17; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const tex = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const mate = (color, roughness = 0.85, mas = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...mas });
  const M = {
    blanco: mate(0xf3f1ec, 0.75), gris: mate(0xd3d2cc, 0.8), beige: mate(0xcfa878, 0.85), techo: mate(0xf4f5f4, 0.45, { metalness: 0.1 }), zinc: mate(0xa9b1b6, 0.45, { metalness: 0.4 }),
    vidrio: mate(0x2d3b44, 0.08, { metalness: 0.55 }), marco: mate(0xf5f5f3, 0.5), verde: mate(0x1f6b57, 0.75, { side: THREE.DoubleSide }), negro: mate(0x17181a, 0.55, { metalness: 0.2 }),
    concreto: mate(0xc9c4b8, 0.95), ladrillo: mate(0xa8816a, 0.9), asfalto: mate(0x595c5e, 0.98), acero: mate(0x26292b, 0.5, { metalness: 0.5 }), sombra: mate(0x5d5046, 0.95), arco: mate(0xffffff, 0.4),
  };
  // todo lo del mismo material se une en una sola malla (la maqueta entera queda en pocas llamadas de dibujo)
  const montones = new Map();
  const echar = (geo, mat, pos, rotY = 0) => { const g = geo.index ? geo.toNonIndexed() : geo; if (rotY) g.rotateY(rotY); if (pos) g.translate(pos.x, pos.y, pos.z); if (!montones.has(mat)) montones.set(mat, []); montones.get(mat).push(g); };
  const caja = (x0, x1, y0, y1, h0, h1, mat) => echar(new THREE.BoxGeometry(x1 - x0, h1 - h0, y1 - y0), mat, P((x0 + x1) / 2, (y0 + y1) / 2, (h0 + h1) / 2));
  // perfil en (x, altura) que se estira a lo hondo de y0 a y1: muros y techos inclinados
  const perfil = (pts, y0, y1, mat) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, h]) => new THREE.Vector2(x, h))), { depth: y1 - y0, bevelEnabled: false }); echar(g, mat, new THREE.Vector3(0, 0, -y1)); };
  const poligono = (pts, mat) => { const g = new THREE.BufferGeometry(), v = []; for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) v.push(...P(...pts[k]).toArray()); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); echar(g, mat); };
  const tubo = (a, b, r, mat, lados = 6) => { const v = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, v.length(), lados); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); echar(g, mat, a.clone().add(b).multiplyScalar(0.5)); };
  // ventanal con marcos de verdad, en una fachada que mira al sur (y fijo) o al oriente/occidente (x fijo)
  const ventanal = (x0, x1, y, h0, h1, cols, filas, frente = -1) => {
    caja(x0, x1, Math.min(y, y + frente * 0.06), Math.max(y, y + frente * 0.06), h0, h1, M.vidrio);
    const a = Math.min(y, y + frente * 0.16), b = Math.max(y, y + frente * 0.16), g = 0.09;
    for (let i = 0; i <= cols; i++) { const x = x0 + (x1 - x0) * i / cols; caja(x - g, x + g, a, b, h0, h1, M.marco); }
    for (let j = 0; j <= filas; j++) { const h = h0 + (h1 - h0) * j / filas; caja(x0, x1, a, b, h - g, h + g, M.marco); }
  };
  const ventanalLado = (x, y0, y1, h0, h1, cols, filas) => {
    caja(x, x + 0.06, y0, y1, h0, h1, M.vidrio); const g = 0.09;
    for (let i = 0; i <= cols; i++) { const y = y0 + (y1 - y0) * i / cols; caja(x, x + 0.16, y - g, y + g, h0, h1, M.marco); }
    for (let j = 0; j <= filas; j++) { const h = h0 + (h1 - h0) * j / filas; caja(x, x + 0.16, y0, y1, h - g, h + g, M.marco); }
  };
  const letrero = (x0, x1, y, h0, h1, map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, h1 - h0), new THREE.MeshStandardMaterial({ map, roughness: 0.6, transparent: true })); m.position.copy(P((x0 + x1) / 2, y - 0.05, (h0 + h1) / 2)); escena.add(m); return m; };

  // ---------- suelo: pasto con manchas grandes (ruido en el shader, para que no se vea el mosaico)
  const pasto = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#6f8c47'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${60 + azar() * 80},${95 + azar() * 70},${30 + azar() * 40},.2)`; g.fillRect(azar() * w, azar() * h, 1 + azar() * 4, 1 + azar() * 4); }
  }, true);
  const conManchas = (mat, fuerza) => { mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vS; float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + 1.0), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float m = ns(vS / 37.0) * 0.5 + ns(vS / 11.0) * 0.3 + ns(vS / 3.1) * 0.2; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.72, 0.84, 0.66), vec3(1.26, 1.15, 0.98), m), ${fuerza.toFixed(2)}); }`);
  }; mat.customProgramCacheKey = () => 'manchas' + fuerza; return mat; };
  pasto.repeat.set(700, 700);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), conManchas(new THREE.MeshStandardMaterial({ map: pasto, roughness: 1 }), 1));
  suelo.rotation.x = -Math.PI / 2; suelo.position.copy(P(90, -220, 0)); suelo.receiveShadow = true; escena.add(suelo);

  caja(-120, -8, -52, -44, 0, 0.07, M.asfalto); caja(-40, -8, -64, -34, 0, 0.075, M.asfalto);           // vía y parqueadero
  for (let k = 0; k < 9; k++) caja(-38 + k * 3.4, -37.9 + k * 3.4, -64, -58.5, 0.07, 0.09, M.arco);
  for (let k = 0; k < 13; k++) caja(13.4, 18.6, -12.6 - k * 2.7, -10.4 - k * 2.7, 0, 0.12, M.concreto);   // losas de la entrada
  caja(40, 182, -14, -5, 0, 0.09, M.ladrillo);                                                          // plazoleta de ladrillo
  for (let k = 0; k < 17; k++) caja(20 + k * 2.6, 22 + k * 2.6, -47.6, -45.6, 0, 0.1, M.concreto);
  caja(70, 73, -58, -14, 0, 0.08, M.concreto); caja(-6, 182, 14, 18, 0, 0.07, M.concreto);

  // ---------- canchas: franjas de corte, líneas y desgaste en las áreas
  const K = 12, tCancha = tex(Math.round(SEDE.canchas[0].largo * K), Math.round(SEDE.canchas[0].ancho * K), (g, w, h) => {
    for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#4b8a35' : '#5c9c40'; g.fillRect((w / 18) * i, 0, w / 18 + 1, h); }
    g.globalAlpha = 0.09; for (let j = 0; j < 12; j++) if (j % 2) { g.fillStyle = '#000'; g.fillRect(0, (h / 12) * j, w, h / 12); } g.globalAlpha = 1;
    for (let i = 0; i < 26000; i++) { g.fillStyle = azar() < 0.5 ? 'rgba(20,60,15,.13)' : 'rgba(190,210,110,.10)'; g.fillRect(azar() * w, azar() * h, 2 + azar() * 4, 1 + azar() * 2); }
    const gasto = (x, y, r) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(168,152,92,.55)'); q.addColorStop(1, 'rgba(168,152,92,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const x of [2.5, 105 - 2.5]) gasto(x * K, h / 2, 5 * K); gasto(w / 2, h / 2, 4 * K); for (let i = 0; i < 9; i++) gasto(azar() * w, azar() * h, (2 + azar() * 4) * K);
    g.strokeStyle = 'rgba(255,255,250,.95)'; g.lineWidth = 0.17 * K; const m = 0.8 * K; g.strokeRect(m, m, w - 2 * m, h - 2 * m);
    g.beginPath(); g.moveTo(w / 2, m); g.lineTo(w / 2, h - m); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 9.15 * K, 0, 7); g.stroke();
    for (const s of [0, 1]) { const x = s ? w - m : m, d = s ? -1 : 1; g.strokeRect(s ? x - 16.5 * K : x, h / 2 - 20.16 * K, 16.5 * K, 40.32 * K); g.strokeRect(s ? x - 5.5 * K : x, h / 2 - 9.16 * K, 5.5 * K, 18.32 * K); g.beginPath(); g.arc(x + d * 11 * K, h / 2, 9.15 * K, s ? Math.PI * 0.705 : -Math.PI * 0.295, s ? Math.PI * 1.295 : Math.PI * 0.295); g.stroke(); }
  });
  const mCancha = conManchas(new THREE.MeshStandardMaterial({ map: tCancha, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 0.45);
  const mRed = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, map: tex(64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.strokeRect(0, 0, 64, 64); }, true) });
  function arco(x, y, d, ancho = 7.32, alto = 2.44, fondo = 2) { // d: hacia dónde queda la red (+1 oriente, -1 occidente)
    const a = ancho / 2, r = 0.07; tubo(P(x, y - a, 0), P(x, y - a, alto), r, M.arco); tubo(P(x, y + a, 0), P(x, y + a, alto), r, M.arco); tubo(P(x, y - a, alto), P(x, y + a, alto), r, M.arco);
    for (const s of [-a, a]) { tubo(P(x, y + s, alto), P(x + d * fondo * 0.5, y + s, alto), 0.03, M.arco); tubo(P(x + d * fondo * 0.5, y + s, alto), P(x + d * fondo, y + s, 0), 0.03, M.arco); }
    const g = new THREE.PlaneGeometry(ancho, Math.hypot(alto, fondo * 0.5)); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ancho * 3, uv.getY(i) * alto * 3);
    const m = new THREE.Mesh(g, mRed), q = [P(x + d * fondo * 0.5, y + a, alto), P(x + d * fondo * 0.5, y - a, alto), P(x + d * fondo, y + a, 0), P(x + d * fondo, y - a, 0)]; q.forEach((v, i) => g.attributes.position.setXYZ(i, v.x, v.y, v.z)); escena.add(m);
  }
  for (const c of SEDE.canchas) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c.largo, c.ancho), mCancha); m.rotation.x = -Math.PI / 2; m.position.copy(P(c.cx, c.cy, 0.1)); m.receiveShadow = true; escena.add(m);
    for (const s of [-1, 1]) arco(c.cx + s * (c.largo / 2 - 0.8), c.cy, s);
  }

  // ---------- mallas: las altas detrás de los dos arcos de cada cancha (de ahí cuelgan las lonas) y la baja alrededor
  const C0 = SEDE.canchas[0], CU = SEDE.canchas.at(-1), MX = C0.largo / 2 + SEDE.malla.fondo;
  const BORDE = { x0: C0.cx - MX - 2.4, x1: C0.cx + MX + 7, y0: CU.cy - CU.ancho / 2 - 8, y1: C0.cy + C0.ancho / 2 + 8 };
  const tMalla = tex(64, 64, (g) => { g.strokeStyle = 'rgba(20,26,23,.8)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }, true);
  const mMalla = new THREE.MeshBasicMaterial({ map: tMalla, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const red = (ax, ay, bx, by, alto) => { const L = Math.hypot(bx - ax, by - ay), g = new THREE.PlaneGeometry(L, alto), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 1.4, uv.getY(i) * alto * 1.4); const r = new THREE.Mesh(g, mMalla); r.position.copy(P((ax + bx) / 2, (ay + by) / 2, alto / 2)); r.rotation.y = Math.atan2(by - ay, bx - ax); r.renderOrder = 2; escena.add(r); };
  for (const c of SEDE.canchas) for (const s of Object.values(SEDE.lados)) {
    const { alto, tramos, tramo } = SEDE.malla, x = c.cx + s * (MX + 0.2), y0 = c.cy - tramos * tramo / 2, y1 = c.cy + tramos * tramo / 2; red(x, y0, x, y1, alto);
    for (let k = 0; k <= tramos; k++) { const y = y0 + k * tramo; tubo(P(x, y, 0), P(x, y, alto + 0.1), 0.09, M.acero); if (k % 2 === 1) tubo(P(x, y, alto * 0.6), P(x + s * 1.9, y, 0), 0.05, M.acero); }
    for (const h of [1.2, SEDE.valla.arriba - SEDE.valla.alto - 0.05, alto]) tubo(P(x, y0, h), P(x, y1, h), 0.05, M.acero);
  }
  { const { x0, x1, y0, y1 } = BORDE; for (const [a, b, c, d] of [[x0, y0, x1, y0], [x0, y0, x0, y1], [x0, y1, x1, y1], [x1, y0, x1, y1]]) { red(a, b, c, d, 3.4); const L = Math.hypot(c - a, d - b), n = Math.round(L / 8); for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n, y = b + (d - b) * i / n; tubo(P(x, y, 0), P(x, y, 3.6), 0.06, M.acero, 5); } tubo(P(a, b, 3.4), P(c, d, 3.4), 0.04, M.acero, 5); } }

  // ---------- administrativo, como en las fotos de dron: techo blanco en "mariposa" con la junta oscura, cuerpo gris,
  // anexo beige bajo, torre de lámina con el escudo sobre la entrada, esquina beige con ventanal y el toldo verde
  {
    caja(0, 25, -10, 8, 0, 7.9, M.gris); perfil([[0, 7.9], [25, 7.9], [20.5, 7.95], [0, 9.3]], -10, 8, M.gris);
    perfil([[25, 0], [40, 0], [40, 9.7], [25, 8.3]], -13, 8, M.beige);
    for (const h of [3.7, 4.0]) caja(24.95, 40.05, -13.05, 8.02, h, h + 0.08, M.sombra);
    caja(-4, 9.5, -14.5, -9.8, 0, 3.4, M.beige); caja(-4.5, 10, -15.1, -9.8, 3.4, 3.75, M.zinc);
    ventanal(0.5, 4, -14.5, 1.1, 2.7, 3, 1); ventanal(5.4, 8.2, -14.5, 1.1, 2.7, 2, 1);
    for (const x of [1.4, 5.2]) ventanal(x, x + 2.5, -10, 5, 6.4, 1, 2);
    ventanal(9.6, 18.4, -10, 4.1, 7.1, 7, 2); ventanal(13.2, 18.8, -10, 0.2, 2.9, 4, 1); caja(12.4, 19.2, -11.6, -9.9, 3.05, 3.4, M.blanco);
    caja(19.2, 25.2, -12.6, -6, 0, 8.2, M.zinc); for (let h = 0.3; h < 8; h += 0.42) caja(19.12, 25.28, -12.7, -6, h, h + 0.16, M.zinc);
    ventanal(28.4, 39.4, -13, 4.3, 8.2, 5, 2); ventanalLado(40, -12.4, -6.5, 4.3, 8.2, 3, 2);
    ventanal(27, 39, -13, 0.3, 2.9, 6, 1);
    // techo en mariposa
    perfil([[-2.6, 9.4], [20.5, 7.9], [42.6, 9.8], [42.6, 10.4], [20.5, 8.5], [-2.6, 10.0]], -16, 9.8, M.techo);
    perfil([[20.2, 8.5], [20.8, 8.5], [20.8, 8.62], [20.2, 8.62]], -16, 9.8, M.negro);
    for (let k = 1; k < 7; k++) { const h = (x) => (x < 20.5 ? 10 - (x + 2.6) / 23.1 * 1.5 : 8.5 + (x - 20.5) / 22.1 * 1.9), y = -16 + k * 3.7; perfil([[-2.6, h(-2.6)], [20.5, h(20.5)], [42.6, h(42.6)], [42.6, h(42.6) + 0.07], [20.5, h(20.5) + 0.07], [-2.6, h(-2.6) + 0.07]], y, y + 0.09, M.zinc); }
    // toldo verde que da la vuelta a la esquina
    poligono([[25.4, -13, 4.2], [25.4, -21.5, 2.8], [47, -21.5, 2.8], [40, -13, 4.2]], M.verde); poligono([[40, -13, 4.2], [47, -21.5, 2.8], [47, -6.5, 2.8], [40, -6.5, 4.2]], M.verde);
    for (const [a, b] of [[[25.4, -21.5], [47, -21.5]], [[47, -21.5], [47, -6.5]]]) poligono([[...a, 2.8], [...a, 2.35], [...b, 2.35], [...b, 2.8]], M.verde);
    for (const [x, y] of [[25.6, -21.3], [32.6, -21.3], [39.8, -21.3], [46.8, -21.3], [46.8, -14], [46.8, -6.7]]) tubo(P(x, y, 0), P(x, y, 2.8), 0.09, M.arco);
    for (let k = 0; k < 6; k++) { const x = 28 + (k % 3) * 6, y = -18.6 + (k > 2 ? 3 : 0); caja(x - 0.8, x + 0.8, y - 0.5, y + 0.5, 0.68, 0.76, M.blanco); caja(x - 0.07, x + 0.07, y - 0.07, y + 0.07, 0, 0.7, M.acero); }
    // el escudo del club (siempre beige) en su tablero sobre la entrada
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#0e0d0b'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#e9cea9'; g.lineWidth = 10; g.strokeRect(12, 12, 488, 488);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const im = new Image(); im.onload = () => { const k = 400 / Math.max(im.width, im.height); g.drawImage(im, 256 - im.width * k / 2, 256 - im.height * k / 2, im.width * k, im.height * k); t.needsUpdate = true; }; im.src = new URL('../media/escudo-dorado.png', import.meta.url).href;
    letrero(19.8, 24.6, -12.72, 3.1, 7.9, t);
  }

  // ---------- gimnasio: nave blanca larga con la banda alta de ventanas y techo de lámina
  {
    const e = SEDE.gimnasio; perfil([[e.x0, 0], [e.x1, 0], [e.x1, e.alto], [e.x0, e.alto]], e.y0, e.y1, M.blanco);
    ventanal(e.x0 + 7, e.x1 - 1.5, e.y0, 5.6, 8.7, 30, 2); caja(e.x0 + 6, e.x1, e.y0 - 0.5, e.y0, 4.7, 5.1, M.zinc);
    for (let x = e.x0 + 8; x < e.x1 - 1; x += 9.6) caja(x - 0.35, x + 0.35, e.y0 - 0.35, e.y0, 0, 5.1, M.gris);
    for (const x of [58, 86]) { ventanal(x, x + 5, e.y0, 0.1, 3, 3, 1); caja(x - 0.6, x + 5.6, e.y0 - 2.2, e.y0, 3.1, 3.3, M.negro); }
    const a = [[e.y0 - 1.6, e.alto + 1], [e.y1 + 0.8, e.alto + 0.1]]; // un agua, hacia atrás
    poligono([[e.x0 - 0.6, a[0][0], a[0][1]], [e.x1 + 0.6, a[0][0], a[0][1]], [e.x1 + 0.6, a[1][0], a[1][1]], [e.x0 - 0.6, a[1][0], a[1][1]]], M.techo);
    caja(e.x0 - 0.6, e.x1 + 0.6, e.y0 - 1.65, e.y0 - 1.5, e.alto + 0.35, e.alto + 1.02, M.techo); caja(e.x0 - 0.6, e.x1 + 0.6, e.y0 - 1.5, e.y0 + 0.1, e.alto, e.alto + 0.5, M.techo);
    for (let x = e.x0 + 1; x < e.x1; x += 2.2) poligono([[x, a[0][0], a[0][1] + 0.08], [x + 0.14, a[0][0], a[0][1] + 0.08], [x + 0.14, a[1][0], a[1][1] + 0.08], [x, a[1][0], a[1][1] + 0.08]], M.zinc);
    for (let k = 0; k < 4; k++) { const x = 52 + k * 15; caja(x, x + 2.6, 2, 4.4, e.alto + 0.3, e.alto + 1.7, M.zinc); }
  }

  // ---------- gradería: primer piso abierto con pilares beige, segundo piso blanco con franja negra, balcón y rótulo
  {
    const e = SEDE.graderia, L = e.x1 - e.x0;
    caja(e.x0, e.x1, e.y0 - 2.6, e.y1, 0, 0.14, M.ladrillo); caja(e.x0, e.x1, e.y0 + 5, e.y1, 0, 3.3, M.beige);
    for (let x = e.x0 + 3; x < e.x1 - 3; x += 7) { caja(x, x + 1.3, e.y0 + 4.9, e.y0 + 5, 0.15, 2.4, M.sombra); ventanal(x + 2.2, x + 5, e.y0 + 5, 1.2, 2.5, 2, 1); }
    for (let x = e.x0 + 0.6; x < e.x1; x += 7) { caja(x, x + 1.1, e.y0 - 0.4, e.y0 + 0.6, 0, 3.4, M.beige); tubo(P(x + 0.55, e.y0 - 2.4, 0), P(x + 0.55, e.y0 - 2.4, e.alto + 0.3), 0.1, M.acero); }
    caja(e.x0, e.x1, e.y0 - 2.7, e.y1, 3.3, 3.62, M.concreto); caja(e.x0, e.x1, e.y0 + 0.5, e.y1, 3.62, e.alto, M.blanco);
    caja(e.x0 + 0.1, e.x1 - 0.1, e.y0 + 0.4, e.y0 + 0.5, 3.62, 4.3, M.negro);
    for (let k = 0; k < 9; k++) { const x = e.x0 + 2.2 + k * (L - 3) / 9; if (k === 4) continue; ventanal(x, x + 3.4, e.y0 + 0.4, 4.4, 6.2, 3, 1); caja(x + 4.1, x + 5.2, e.y0 + 0.36, e.y0 + 0.5, 3.65, 6, M.sombra); }
    for (const h of [4.0, 4.3, 4.65]) tubo(P(e.x0, e.y0 - 2.6, h), P(e.x1, e.y0 - 2.6, h), 0.035, M.acero, 5); for (let x = e.x0; x <= e.x1; x += 1.75) tubo(P(x, e.y0 - 2.6, 3.6), P(x, e.y0 - 2.6, 4.65), 0.03, M.acero, 4);
    perfil([[e.x0 - 0.8, e.alto + 0.2], [e.x1 + 0.8, e.alto + 0.2], [e.x1 + 0.8, e.alto + 0.5], [e.x0 - 0.8, e.alto + 0.5]], e.y0 - 3.4, e.y1 + 0.6, M.negro);
    const xr = e.x0 + 2.2 + 4 * (L - 3) / 9 - 1; caja(xr - 4, xr + 11, e.y0 - 2.75, e.y0 - 2.62, 3.75, 5.75, M.negro);
    letrero(xr - 4, xr + 11, e.y0 - 2.78, 3.75, 5.75, tex(1500, 200, (g, w, h) => { g.fillStyle = '#e9cea9'; g.font = '700 150px Owners, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('INTER BOGOTÁ', w / 2, h * 0.54); }));
    arco(150, -34, 1, 3, 1.8, 1); arco(126, -34, -1, 3, 1.8, 1);
  }

  // ---------- lo que hay en un entrenamiento: carpas, colchonetas, conos, estacas y arcos chicos
  const carpa = (x, y, mat, l = 4) => { const a = l / 2; for (const [i, j] of [[-a, -a], [a, -a], [a, a], [-a, a]]) tubo(P(x + i, y + j, 0), P(x + i, y + j, 2.4), 0.05, M.acero, 5); const g = new THREE.ConeGeometry(l * 0.74, 1.3, 4); g.rotateY(Math.PI / 4); echar(g, mat, P(x, y, 3.05)); };
  const cono = (x, y, mat) => echar(new THREE.ConeGeometry(0.22, 0.4, 8), mat, P(x, y, 0.3)), naranja = mate(0xf26a1b, 0.7), limon = mate(0xd8e23a, 0.7), gris2 = mate(0x3b4149, 0.9);
  { const c = SEDE.canchas[0]; carpa(c.cx - 34, c.cy + 24, M.negro, 5); carpa(c.cx - 26, c.cy + 24, M.blanco); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.28; caja(c.cx - 26 + Math.cos(a) * 9 - 0.9, c.cx - 26 + Math.cos(a) * 9 + 0.9, c.cy - 14 + Math.sin(a) * 7 - 0.3, c.cy - 14 + Math.sin(a) * 7 + 0.3, 0.1, 0.18, gris2); }
    for (let k = 0; k < 20; k++) { const a = k / 20 * 6.28; cono(c.cx + 22 + Math.cos(a) * 17, c.cy - 2 + Math.sin(a) * 21, naranja); } }
  { const c = SEDE.canchas[2]; carpa(c.cx, c.cy + 38, M.blanco); carpa(c.cx + 8, c.cy + 38, M.blanco); for (let k = 0; k < 8; k++) { tubo(P(c.cx + 10 + k * 3, c.cy - 16, 0), P(c.cx + 10 + k * 3, c.cy - 16, 1.7), 0.04, limon, 5); cono(c.cx + 10 + k * 3, c.cy - 11, limon); } arco(c.cx - 4, c.cy + 10, 1, 3, 1.8, 1); arco(c.cx - 30, c.cy + 10, -1, 3, 1.8, 1); }
  { const c = SEDE.canchas[3]; carpa(c.cx - 40, c.cy + 38, M.negro); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28; cono(c.cx - 8 + Math.cos(a) * 30, c.cy + Math.sin(a) * 22, limon); } }
  for (const [x, y, c] of [[-35, -61, 0xe9e9e6], [-28.2, -61, 0x23272b], [-21.4, -61, 0x8b1a2b], [-31.6, -37, 0xb9bdc0], [-18, -37, 0x1d2f4a]]) { const m = mate(c, 0.35, { metalness: 0.3 }); caja(x - 0.9, x + 0.9, y - 2.1, y + 2.1, 0.35, 0.95, m); caja(x - 0.8, x + 0.8, y - 1.1, y + 1.3, 0.95, 1.5, M.vidrio); }
  { const m = mate(0xe8e8e4, 0.4); caja(-16, -13.4, -41, -34.5, 0.5, 3.1, m); caja(-16.05, -13.35, -40.4, -35, 1.6, 2.5, M.vidrio); } // el bus

  for (const [mat, geos] of montones) { const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; })), mat); m.castShadow = m.receiveShadow = true; escena.add(m); }

  // ---------- plantas (instanciadas): árboles, pinos oscuros del lado del administrativo, setos y jardines
  {
    const uno = new THREE.Vector3(0, 1, 0), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color();
    // copa irregular: esfera deformada, más oscura por debajo
    const bola0 = new THREE.IcosahedronGeometry(1, 2); bola0.deleteAttribute('uv'); bola0.deleteAttribute('normal'); const copaGeo = mergeVertices(bola0); { const p = copaGeo.attributes.position, v = new THREE.Vector3(), cs = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 1 + 0.13 * Math.sin(v.x * 5.1 + v.y * 3.3) * Math.cos(v.z * 4.7) + 0.08 * Math.sin(v.y * 9 + v.x * 7); p.setXYZ(i, v.x * r, v.y * r, v.z * r); const s = 0.62 + 0.38 * Math.max(0, Math.min(1, (v.y + 0.7) / 1.3)); cs.push(s, s, s); } copaGeo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); copaGeo.computeVertexNormals(); }
    const poner = (geo, mat, lista, sombra = true) => { const m = new THREE.InstancedMesh(geo, mat, lista.length); lista.forEach(([p, s, giro, c], i) => { q.setFromAxisAngle(uno, giro); mm.compose(p, q, sc.set(...s)); m.setMatrixAt(i, mm); m.setColorAt(i, col.set(c)); }); m.castShadow = sombra; m.receiveShadow = true; escena.add(m); return m; };
    const verdeDe = (a, b, l0, l1) => new THREE.Color().setHSL(a + azar() * (b - a), 0.42 + azar() * 0.2, l0 + azar() * (l1 - l0));
    const copas = [], troncos = [], pinos = [], matas = [];
    const arbol = (x, y, r) => { const alto = r * 1.5 + 2.4, c = verdeDe(0.24, 0.32, 0.13, 0.22); for (let j = 0; j < 4; j++) { const a = azar() * 6.28, d = j ? r * 0.55 : 0, f = j ? 0.6 + azar() * 0.2 : 1; copas.push([P(x + Math.cos(a) * d, y + Math.sin(a) * d, alto + (j ? r * (azar() * 0.7 - 0.2) : 0)), [r * f, r * f * 0.86, r * f], azar() * 6.28, c.clone().offsetHSL(0, 0, (azar() - 0.4) * 0.05)]); } troncos.push([P(x, y, 0), [r * 0.32, alto, r * 0.32], 0, '#5a4632']); };
    const pino = (x, y, h) => { const c = verdeDe(0.3, 0.38, 0.1, 0.16); for (let j = 0; j < 5; j++) { const t = j / 5, r = h * 0.24 * (1 - t * 0.78); pinos.push([P(x, y, h * (0.12 + t * 0.7)), [r, h * 0.32, r], azar() * 6, c.clone().offsetHSL(0, 0, t * 0.04)]); } troncos.push([P(x, y, 0), [0.8, h * 0.4, 0.8], 0, '#4b3a2a']); };
    const seto = (x0, y0, x1, y1, alto, tono) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L / (alto * 0.8)); for (let i = 0; i <= n; i++) matas.push([P(x0 + (x1 - x0) * i / n + (azar() - 0.5) * 0.3, y0 + (y1 - y0) * i / n + (azar() - 0.5) * 0.3, alto * 0.42), [alto * 0.62, alto * 0.62, alto * 0.62], azar() * 6, tono === 'rojo' ? new THREE.Color().setHSL(0.985, 0.55, 0.15 + azar() * 0.08) : verdeDe(0.24, 0.32, 0.16, 0.24)]); };
    // jardines del administrativo y la plazoleta
    for (let k = 0; k < 34; k++) { const lado = k % 2, x = lado ? 20 + azar() * 24 : -6 + azar() * 18, y = lado ? -23 - azar() * 5 : -16.5 - azar() * 7, r = 0.4 + azar() * 0.7; matas.push([P(x, y, r * 0.6), [r * 1.2, r, r * 1.2], azar() * 6, verdeDe(0.2, 0.34, 0.16, 0.32)]); }
    seto(50, -15.4, 68, -15.4, 1, 'rojo'); seto(76, -15.4, 106, -15.4, 1, 'rojo'); seto(12.6, -14, 12.6, -44, 0.8); seto(19.4, -14, 19.4, -44, 0.8); seto(-8, -30, -8, 8, 1.2);
    for (const [x, y] of [[21.2, -15.5], [10.8, -17], [23, -25], [4, -21], [47.5, -25]]) for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; matas.push([P(x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, 1.5), [1.1, 0.16, 0.34], -a, verdeDe(0.24, 0.28, 0.3, 0.38)]); } // helechos
    for (let k = 0; k < 14; k++) pino(-12 - azar() * 12, -28 + azar() * 40, 11 + azar() * 9);
    // hileras: detrás de los edificios, borde occidental, cierre del sur y del oriente
    for (let x = -30; x < 200; x += 8 + azar() * 5) arbol(x, 32 + azar() * 7, 2.6 + azar() * 1.8);
    for (let y = -70; y > -485; y -= 9 + azar() * 6) arbol(-32 - azar() * 14, y, 2.6 + azar() * 2);
    for (let x = -20; x < 190; x += 7 + azar() * 4) { arbol(x, BORDE.y0 - 14 - azar() * 6, 2.8 + azar() * 1.8); if (azar() < 0.5) pino(x + 3, BORDE.y0 - 28 - azar() * 10, 12 + azar() * 8); }
    for (let y = -46; y > -485; y -= 8 + azar() * 6) arbol(BORDE.x1 + 14 + azar() * 10, y, 2.8 + azar() * 1.8);
    seto(BORDE.x0 - 3, BORDE.y0 - 4, BORDE.x1 + 3, BORDE.y0 - 4, 2); seto(BORDE.x1 + 5, BORDE.y0, BORDE.x1 + 5, BORDE.y1, 2);
    // campo alrededor: potreros con cercas vivas (hileras) y grupos sueltos
    for (let k = 0; k < 30; k++) { const v = azar() < 0.5, a = -700 + azar() * 1600, b = -1000 + azar() * 1700, L = 120 + azar() * 260; for (let t = 0; t < L; t += 9 + azar() * 6) { const x = v ? a : a + t, y = v ? b + t : b; if (x > -60 && x < 215 && y > -510 && y < 70) continue; arbol(x + azar() * 3, y + azar() * 3, 2.6 + azar() * 2.4); } }
    const m3 = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }), tronco = new THREE.CylinderGeometry(0.5, 0.8, 1, 6); tronco.translate(0, 0.5, 0);
    poner(copaGeo, m3, copas); poner(tronco, mate(0xffffff, 1), troncos); poner(new THREE.ConeGeometry(1, 1, 8), mate(0xffffff, 1, { flatShading: true }), pinos); poner(copaGeo, m3, matas);
  }
  { // cerros bajos de la sabana y galpones lejanos
    for (const [r, h, c, s] of [[1900, 130, 0x7d9484, 1], [2500, 210, 0x93a7a4, 5], [3200, 300, 0xa9b9be, 9]]) {
      const v = [], ix = [], n = 180; for (let i = 0; i <= n; i++) { const a = i / n * 6.283, al = h * (0.45 + 0.3 * Math.sin(a * 5 + s) + 0.18 * Math.sin(a * 13 + s * 2) + 0.08 * Math.sin(a * 31)); v.push(90 + Math.cos(a) * r, -5, 180 + Math.sin(a) * r, 90 + Math.cos(a) * r * 1.08, Math.max(8, al), 180 + Math.sin(a) * r * 1.08); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); escena.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false, toneMapped: false })));
    }
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); const m = new THREE.InstancedMesh(g, mate(0xffffff, 0.9), 70), mm = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 70; i++) { const a = azar() * 6.28, r = 560 + azar() * 1100; mm.compose(new THREE.Vector3(90 + Math.cos(a) * r, 0, 180 + Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), azar()), new THREE.Vector3(18 + azar() * 40, 5 + azar() * 6, 14 + azar() * 20)); m.setMatrixAt(i, mm); m.setColorAt(i, new THREE.Color(['#e6e3da', '#cfcbc0', '#b98d74', '#dcd9d2'][(azar() * 4) | 0])); } escena.add(m);
  }

  // ---------- espacios: en cada malla, 8 lonas para marcas; las 3 del centro son del club y no se venden
  const espacios = [], zonas = [], resaltes = crearResaltes(), V6 = SEDE.valla, centroH = V6.arriba - V6.alto / 2, LADOS = Object.keys(SEDE.lados);
  const todos = SEDE.canchas.flatMap((c) => LADOS.flatMap((l) => tramosDe(c.n, l)));
  for (const v of todos) if (v.id) {
    const m = crearEspacio({ id: v.id, centro: P(v.x, v.y, centroH), normal: new THREE.Vector3(-v.s, 0, 0), ancho: V6.ancho, alto: V6.alto, numero: `${v.cancha}${v.lado.toUpperCase()}.${v.k}`, medida: '6 × 2,5 m', tipo: 'valla', lona: true });
    m.userData.cancha = v.cancha; espacios.push(m); escena.add(m);
  }
  { // las del club y el revés de todas (de espaldas se ve la tela, con el logo apenas marcado)
    const hoja = new THREE.PlaneGeometry(V6.ancho, V6.alto), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), uno = new THREE.Vector3(1, 1, 1), eje = new THREE.Vector3(0, 1, 0);
    const colgar = (lista, mat, atras) => { const im = new THREE.InstancedMesh(hoja, mat, lista.length); lista.forEach((v, i) => im.setMatrixAt(i, mm.compose(P(v.x + (atras ? v.s * 0.05 : 0), v.y, centroH), q.setFromAxisAngle(eje, (atras ? v.s : -v.s) * Math.PI / 2), uno))); im.frustumCulled = false; escena.add(im); return im; };
    for (const cual of ['inter', 'escudo']) {
      const map = new THREE.TextureLoader().load(new URL(`../media/vallas/lona-${cual}.png`, import.meta.url).href); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      colgar(todos.filter((v) => v.club === cual), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false }));
    }
    colgar(todos, new THREE.MeshBasicMaterial({ color: 0xdcdcd6, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }), true).renderOrder = 6;
  }
  const zona = (id, x0, x1, y0, y1, h) => { const z = crearZona({ id, centro: P((x0 + x1) / 2, (y0 + y1) / 2, h / 2), tam: new THREE.Vector3(x1 - x0, h, y1 - y0) }); zonas.push(z.caza); escena.add(z.caza, z.luz); };
  zona('administrativa', -4.6, 39.8, -16.5, 10, 11); { const e = SEDE.gimnasio; zona('gimnasio', e.x0 + 0.3, e.x1 - 0.2, e.y0 - 2, e.y1 + 1.2, e.alto + 1.6); } { const e = SEDE.graderia; zona('graderia', e.x0 + 0.2, e.x1 + 1, e.y0 - 3.6, e.y1 + 1, e.alto + 1); }
  for (const c of SEDE.canchas) zona('cancha-' + c.n, c.cx - c.largo / 2 - 2, c.cx + c.largo / 2 + 2, c.cy - c.ancho / 2 - 2, c.cy + c.ancho / 2 + 2, 1);

  // ---------- entrenamiento: rondo y trote en la 1, partido en la 2, rondo en la 3, trote en la 4 y rondo en la 5
  const rojo = ['#a3182f', '#141416'], negro = ['#17181b', '#17181b'], peto = ['#2f6fb4', '#141416'], claro = ['#f1efe9', '#141416'];
  const jug = crearJugadores(escena, { cuantos: 75, escala: 1.35, altura: 0.1, uniforme: (i) => (i < 9 ? rojo : i < 11 ? peto : i < 21 ? rojo : i < 43 ? ((i - 21) % 11 === 0 ? ['#d9a441', '#d9a441'] : i < 32 ? rojo : claro) : i < 52 ? peto : i < 54 ? rojo : i < 62 ? claro : i < 64 ? negro : i < 73 ? rojo : peto) });
  const [c1, c2, c3, c4, c5] = SEDE.canchas, bola = () => crearBalon(escena, 0.26);
  const quietos = [[c1.cx - 14, c1.cy + 6], [c2.cx - 4, c2.cy + 37]];
  const escenas = [
    rondo({ jugadores: jug, balon: bola(), desde: 0, cx: c1.cx - 8, cz: -(c1.cy - 2), r: 7, altura: 0.1 }), circuito({ jugadores: jug, desde: 11, cuantos: 10, cx: c1.cx + 22, cz: -(c1.cy - 2), rx: 18.5, rz: 22.5 }),
    partido({ jugadores: jug, balon: bola(), desde: 21, largo: 101, ancho: 64, altura: 0.1, aMundo: (u, v) => [c2.cx + u, -(c2.cy + v)] }),
    rondo({ jugadores: jug, balon: bola(), desde: 43, cx: c3.cx - 17, cz: -(c3.cy + 10), r: 8, altura: 0.1, semilla: 8 }), circuito({ jugadores: jug, desde: 54, cuantos: 8, cx: c4.cx - 8, cz: -c4.cy, rx: 31.5, rz: 23.5, vel: 3.9 }),
    rondo({ jugadores: jug, balon: bola(), desde: 64, cx: c5.cx + 14, cz: -(c5.cy + 4), r: 8, altura: 0.1, semilla: 13 }),
    (t, dt) => quietos.forEach(([x, y], i) => jug.mover(62 + i, x + Math.sin(t * 0.2 + i) * 2, -y, dt)),
  ];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; let hecho = false;
  const vida = [(t, dt) => { if (quieto && hecho) return; escenas.forEach((f) => f(t, dt)); jug.listo(); hecho = true; }];

  // ---------- vistas: la dirección es fija y la distancia la calcula el encuadre (puntos = lo que debe caber).
  // Se mira desde el occidente: el administrativo a la izquierda, las canchas en fila hacia la derecha y las vallas de frente
  const V = (pos, mira, fov, puntos, mas = {}) => ({ pos: P(...pos), mira: P(...mira), fov, puntos, ...mas, ...(mas.vertical ? { vertical: { pos: P(...mas.vertical[0]), mira: P(...mas.vertical[1]) } } : {}) });
  const caja8 = (x0, x1, y0, y1, h) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [P(x, y, 0), P(x, y, h)]));
  const porId = Object.fromEntries(espacios.map((m) => [m.userData.id, m])), todo = [...caja8(-4, 178, -16, 10, 9), ...caja8(C0.cx - MX, C0.cx + MX, CU.cy - 34, C0.cy + 34, 7)];
  const vistas = {
    general: V([-165, -178, 104], [70, -226, 0], 48, todo, { aire: 0.97, vertical: [[-70, -640, 280], [80, -220, 0]] }),
    cenital: V([69, -229, 470], [70, -229, 0], 36, todo),
    canchas: V([-130, -238, 88], [70, -264, 0], 46, caja8(C0.cx - MX, C0.cx + MX, CU.cy - 34, C0.cy + 34, 7), { aire: 1, vertical: [[-60, -640, 220], [60, -264, 0]] }),
    administrativa: V([-6, -62, 22], [20, -6, 4], 38, caja8(-4, 44, -18, 6, 9), { aire: 1.04 }),
    gimnasio: V([48, -62, 20], [74, 0, 5], 40, caja8(40, 108, -6, 6, 10)),
    graderia: V([118, -58, 16], [143, 0, 4], 40, caja8(108, 178, -5, 5, 8)),
  };
  const anclas = { administrativa: P(18, -4, 12.5), gimnasio: P(74, 3, 13), graderia: P(143, 3, 10.5) };
  for (const c of SEDE.canchas) {
    anclas['cancha-' + c.n] = P(c.cx, c.cy, 2);
    vistas['cancha-' + c.n] = V([c.cx - 92, c.cy - 46, 60], [c.cx, c.cy, 0], 40, caja8(c.cx - MX, c.cx + MX, c.cy - 34, c.cy + 34, 7), { aire: 1, vertical: [[c.cx - 62, c.cy - 74, 78], [c.cx, c.cy, 0]] });
    for (const l of LADOS) {
      const s = SEDE.lados[l], mx = c.cx + s * MX, vs = vallasDe(c.n, l), id = `malla-${c.n}-${l}`; anclas[id] = P(mx, c.cy, 9.4);
      // de frente a la malla, desde la cancha; en el celular, más de lado para que la fila quepa en lo angosto
      vistas[id] = V([mx - s * 52, c.cy - 20, 13], [mx, c.cy, 4], 38, vs.flatMap((v) => esquinas(porId[v.id])), { aire: 1.06, vertical: [[mx - s * 30, c.cy - 42, 12], [mx, c.cy, 4]] });
      for (const v of vs) { vistas[v.id] = V([mx - s * 17, v.y - 7, 4], [mx, v.y, centroH - 0.6], 34, esquinas(porId[v.id]), { aire: 1.7 }); anclas[v.id] = P(v.x, v.y, V6.arriba + 1); }
    }
  }
  return armar({ renderer, escena, camara, controles, lienzo, vistas, espacios, zonas, resaltes, anclas, vida, limites: { x0: -20, x1: 185, y0: -472, y1: 24 } });
}
