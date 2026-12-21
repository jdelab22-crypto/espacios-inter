// Maqueta 3D de la sede del Inter (three.js). Distribución según los videos de dron de julio:
// una sola línea de construcción —administrativo (escudo, toldo verde) → gimnasio (nave blanca con ventanal alto)
// → gradería "INTER BOGOTÁ"— y AL FRENTE de los edificios (hacia donde miran las fachadas) las 4 canchas, paralelas
// a los edificios y en fila hacia el frente (cada una más lejos), la primera frente al administrativo. Cada cancha
// tiene en el extremo del lado de la gradería (oriente, detrás del arco) su malla alta con 6 vallas de 6 × 6 m.
// Visto como el plano de Julián: el administrativo a la izquierda y las canchas a la derecha, verticales.
// Medidas APROXIMADAS: ajustar SEDE cuando haya plano.
// Coordenadas: x = oriente, y = norte, metros (P(x, y, altura)).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { P, crearEspacio, crearZona, crearResaltes, armar } from '../motor.js';
import { crearProyeccion } from '../estadio/proyeccion.js';

export const SEDE = {
  admin: { x0: 0, x1: 40, y0: -14, y1: 8, alto: 8.5 },
  gimnasio: { x0: 40, x1: 108, y0: -6, y1: 12, alto: 9.5 },
  graderia: { x0: 108, x1: 178, y0: -3, y1: 9, alto: 7 },
  // 4 canchas al frente de los edificios, paralelas a ellos (largo oriente-occidente) y en fila hacia el frente:
  // la 1 frente al administrativo y cada una más lejos; cada una con su malla alta en el extremo del lado de la
  // gradería (mx, oriente), detrás del arco, donde van sus 6 vallas mirando a la cancha
  canchas: [1, 2, 3, 4].map((n, i) => ({ n, cx: 52, cy: -99 - i * 82, largo: 105, ancho: 68, mx: 52 + 105 / 2 + 5 })),
  malla: { alto: 9 },
  valla: { lado: 6, separacion: 1.2, base: 1.6, porCancha: 6 },
};

export function vallasDe(n) {
  const c = SEDE.canchas[n - 1], { lado, separacion, porCancha } = SEDE.valla;
  const total = porCancha * lado + (porCancha - 1) * separacion;
  return Array.from({ length: porCancha }, (_, k) => ({ id: `valla-${n}-${k + 1}`, cancha: n, k: k + 1, x: c.mx, y: c.cy + total / 2 - lado / 2 - k * (lado + separacion) }));
}

export async function crear(lienzo) {
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.6;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // todo es estático: la sombra se calcula una vez

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 30000);
  const controles = new OrbitControls(camara, lienzo);
  Object.assign(controles, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: Math.PI * 0.47, minDistance: 8, maxDistance: 900, enablePan: false });

  // cielo de mediodía nublado-claro (como los videos) y sol alto desde el oriente
  const cielo = new Sky(); cielo.scale.setScalar(20000);
  const u = cielo.material.uniforms;
  u.turbidity.value = 3.5; u.rayleigh.value = 2.2; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.82;
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 58), THREE.MathUtils.degToRad(125));
  u.sunPosition.value.copy(dirSol);
  // bóveda del cielo: geometría lejana para que el cielo de las fotos también se proyecte
  { const b = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xd9e3ea, side: THREE.BackSide, fog: false }));
    b.position.copy(P(90, 150, -200)); escena.add(b); }
  const pmrem = new THREE.PMREMGenerator(renderer);
  { const e = new THREE.Scene(), c = new Sky(); c.scale.setScalar(3000); c.material.uniforms.sunPosition.value.copy(dirSol); e.add(c); escena.environment = pmrem.fromScene(e, 0.04).texture; escena.environmentIntensity = 0.6; }
  const sol = new THREE.DirectionalLight(0xfff4e4, 3.2);
  sol.position.copy(dirSol).multiplyScalar(420).add(P(80, -180, 0)); sol.target.position.copy(P(80, -180, 0));
  sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -340, right: 340, top: 340, bottom: -340, near: 20, far: 1300 });
  sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.05;
  escena.add(sol, sol.target, new THREE.HemisphereLight(0xdfeaff, 0x55663f, 0.6));
  escena.fog = new THREE.Fog(0xdde5ea, 450, 2600);

  const azar = (() => { let s = 17; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const tex = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const M = {
    blanco: new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.7 }),
    techo: new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.15 }),
    beige: new THREE.MeshStandardMaterial({ color: 0xd6c39a, roughness: 0.85 }),
    gris: new THREE.MeshStandardMaterial({ color: 0x9ea4a8, roughness: 0.6, metalness: 0.3 }),
    vidrio: new THREE.MeshPhysicalMaterial({ color: 0x3b4d58, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.4 }),
    verde: new THREE.MeshStandardMaterial({ color: 0x2c6a55, roughness: 0.7, side: THREE.DoubleSide }),
    negro: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5, metalness: 0.4 }),
    concreto: new THREE.MeshStandardMaterial({ color: 0xbdb7aa, roughness: 0.9 }),
    piso: new THREE.MeshStandardMaterial({ color: 0x8c6f5a, roughness: 0.6 }),
    asfalto: new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: 0.95 }),
    poste: new THREE.MeshStandardMaterial({ color: 0x2a2d2c, roughness: 0.5, metalness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0x1a1f1c, roughness: 0.8, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  };
  const caja = (x0, x1, y0, y1, h0, h1, mat, sombra = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h1 - h0, y1 - y0), mat);
    m.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, (h0 + h1) / 2)); m.castShadow = sombra; m.receiveShadow = true; escena.add(m); return m;
  };

  // ---------- suelo
  const pasto = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#6f9548'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(${50 + azar() * 70},${90 + azar() * 60},${30 + azar() * 30},.22)`; g.fillRect(azar() * w, azar() * h, 2 + azar() * 7, 2 + azar() * 7); }
  }, true);
  pasto.repeat.set(40, 40);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: pasto, roughness: 1 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.copy(P(90, 150, 0)); suelo.receiveShadow = true; escena.add(suelo);
  caja(-70, -4, -50, -42, 0, 0.06, M.asfalto, false);  // vía de llegada
  caja(-28, -4, -58, -30, 0, 0.06, M.asfalto, false);  // parqueadero
  caja(14, 18, -40, -14, 0, 0.08, M.concreto, false);  // sendero de la entrada
  caja(40, 108, -16, -6, 0, 0.07, M.concreto, false);  // plazoleta frente al gimnasio
  caja(-6, 182, 14, 20, 0, 0.07, M.concreto, false);   // sendero detrás de la línea de edificios
  caja(58, 62, -60, -16, 0, 0.07, M.concreto, false);   // sendero del gimnasio a las canchas

  // ---------- canchas
  function texCancha(largo, ancho) {
    const k = 10;
    return tex(Math.round(largo * k), Math.round(ancho * k), (g, w, h) => {
      for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#4c8a33' : '#58983c'; g.fillRect((w / 14) * i, 0, w / 14 + 1, h); }
      const img = g.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (azar() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.5; }
      g.putImageData(img, 0, 0);
      g.strokeStyle = 'rgba(250,250,245,.95)'; g.lineWidth = 0.14 * k;
      const m = 0.8 * k; g.strokeRect(m, m, w - 2 * m, h - 2 * m);
      g.beginPath(); g.moveTo(w / 2, m); g.lineTo(w / 2, h - m); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 9.15 * k, 0, Math.PI * 2); g.stroke();
      for (const s of [0, 1]) {
        const x = s ? w - m : m, d2 = s ? -1 : 1;
        g.strokeRect(s ? x - 16.5 * k : x, h / 2 - 20.16 * k, 16.5 * k, 40.32 * k);
        g.strokeRect(s ? x - 5.5 * k : x, h / 2 - 9.16 * k, 5.5 * k, 18.32 * k);
        g.beginPath(); g.arc(x + d2 * 11 * k, h / 2, 9.15 * k, s ? Math.PI * 0.7 : -Math.PI * 0.3, s ? Math.PI * 1.3 : Math.PI * 0.3); g.stroke();
      }
    });
  }
  const matArco = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const tubo = (a, b, r = 0.07) => { const v = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 8), matArco); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); m.castShadow = true; escena.add(m); };
  for (const c of SEDE.canchas) {
    // largo oriente-occidente (x), ancho norte-sur (y): paralela a los edificios
    caja(c.cx - c.largo / 2 - 5, c.cx + c.largo / 2 + 5, c.cy - c.ancho / 2 - 5, c.cy + c.ancho / 2 + 5, 0, 0.08, new THREE.MeshStandardMaterial({ color: 0x5b8a3a, roughness: 1 }), false);
    const g = new THREE.PlaneGeometry(c.largo, c.ancho);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texCancha(c.largo, c.ancho), roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(P(c.cx, c.cy, 0.12)); m.receiveShadow = true; escena.add(m);
    for (const s of [-1, 1]) {
      const x = c.cx + s * (c.largo / 2 - 0.8), w = 3.66;
      tubo(P(x, c.cy - w, 0), P(x, c.cy - w, 2.44)); tubo(P(x, c.cy + w, 0), P(x, c.cy + w, 2.44)); tubo(P(x, c.cy - w, 2.44), P(x, c.cy + w, 2.44));
    }
  }
  // carpas blancas de entrenamiento en la cancha 1 (como en las fotos)
  for (const k of [-1, 0, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 4), M.blanco); t.position.copy(P(SEDE.canchas[0].cx - 30, SEDE.canchas[0].cy - 12 + k * 9, 3)); t.rotation.y = Math.PI / 4; t.castShadow = true; escena.add(t); }

  // ---------- la malla alta en el extremo de cada cancha del lado de la gradería, con postes, y la malla baja alrededor
  const C0 = SEDE.canchas[0], C3 = SEDE.canchas[3];
  const BORDE = { x0: C0.cx - C0.largo / 2 - 8, x1: C0.mx + 6, y0: C3.cy - C3.ancho / 2 - 8, y1: C0.cy + C0.ancho / 2 + 8 };
  {
    const { alto } = SEDE.malla;
    for (const c of SEDE.canchas) {
      const x = c.mx, y0 = c.cy - c.ancho / 2 - 5, y1 = c.cy + c.ancho / 2 + 5;
      const red = new THREE.Mesh(new THREE.PlaneGeometry(y1 - y0, alto), M.red);
      red.position.copy(P(x, (y0 + y1) / 2, alto / 2)); red.rotation.y = Math.PI / 2; escena.add(red);
      for (let y = y0; y <= y1 + 0.1; y += 7.8) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, alto + 0.6, 8), M.poste); p.position.copy(P(x + 0.2, y, (alto + 0.6) / 2)); p.castShadow = true; escena.add(p); }
      caja(x - 0.05, x + 0.05, y0, y1, alto - 0.1, alto + 0.1, M.poste, false);
    }
    const { x0, x1, y0, y1 } = BORDE;
    for (const [a, b] of [[[x0, y0], [x1, y0]], [[x0, y0], [x0, y1]], [[x0, y1], [x1, y1]], [[x1, y0], [x1, y1]]]) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = new THREE.Mesh(new THREE.PlaneGeometry(L, 4), M.red);
      r.position.copy(P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2)); r.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); escena.add(r);
      for (let t = 0; t <= L; t += 8) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), M.poste); p.position.copy(P(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L, 2.1)); escena.add(p); }
    }
  }

  // ---------- edificios
  const ventanas = (cols, filas, marco = '#e9e9e6', vidrio = '#3d4f5a') => tex(cols * 64, filas * 64, (g, w, h) => {
    g.fillStyle = marco; g.fillRect(0, 0, w, h);
    for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) { g.fillStyle = vidrio; g.fillRect(i * 64 + 5, j * 64 + 5, 54, 54); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(i * 64 + 5, j * 64 + 5, 26, 54); }
  });
  const fachada = (x0, x1, y, h0, h1, map, frente = -1) => { // plano pegado a una fachada que mira al sur (frente = -1) o al norte
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, h1 - h0), new THREE.MeshStandardMaterial({ map, roughness: 0.3, metalness: 0.1 }));
    m.position.copy(P((x0 + x1) / 2, y + frente * 0.06, (h0 + h1) / 2)); if (frente > 0) m.rotation.y = Math.PI; escena.add(m); return m;
  };
  { // administrativo: volumen beige, cuerpo gris con el escudo, techo blanco que vuela, toldo verde
    const e = SEDE.admin;
    caja(e.x0, e.x1, e.y0 + 4, e.y1, 0, e.alto, M.blanco);
    caja(e.x0 + 4, e.x0 + 17, e.y0, e.y0 + 6, 0, e.alto - 0.5, M.gris);
    caja(e.x0 + 17, e.x1 - 2, e.y0 + 1, e.y0 + 7, 0, e.alto, M.beige);
    caja(e.x0 - 4, e.x0 + 4, e.y0 + 3, e.y0 + 9, 0, 3.4, M.beige);
    caja(e.x0 - 1.5, e.x1 + 1.5, e.y0 - 1, e.y1 + 1, e.alto, e.alto + 0.45, M.techo).rotation.z = 0.025;
    fachada(e.x0 + 19, e.x0 + 30, e.y0 + 1, 3.6, 7.6, ventanas(4, 2));
    fachada(e.x0 + 6, e.x0 + 15, e.y0, 0.4, 3.2, ventanas(4, 1));
    // el escudo del club en la fachada (siempre el escudo beige)
    // el escudo del club en la fachada (siempre el escudo beige): el fondo blanco del archivo se vuelve transparente
    const lienzoEscudo = document.createElement('canvas'); lienzoEscudo.width = lienzoEscudo.height = 240;
    const escudo = new THREE.CanvasTexture(lienzoEscudo); escudo.colorSpace = THREE.SRGBColorSpace; escudo.anisotropy = 8;
    { const im = new Image(); im.onload = () => {
      const g = lienzoEscudo.getContext('2d'); g.drawImage(im, 0, 0, 240, 240);
      const d = g.getImageData(0, 0, 240, 240);
      for (let i = 0; i < d.data.length; i += 4) { const a = Math.max(0, Math.min(255, (255 - Math.min(d.data[i], d.data[i + 1], d.data[i + 2])) * 3 - 30)); d.data.set([233, 206, 169, a], i); }
      g.putImageData(d, 0, 0); escudo.needsUpdate = true;
    }; im.src = new URL('../media/escudo-beige.png', import.meta.url).href; }
    fachada(e.x0 + 7.8, e.x0 + 12.2, e.y0, 3.6, 8.0, escudo).material.transparent = true;
    const toldo = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), M.verde); toldo.position.copy(P(e.x0 + 26, e.y0 - 3.4, 3.4)); toldo.rotation.x = -Math.PI / 2 + 0.28; toldo.castShadow = true; escena.add(toldo);
    for (const x of [18, 26, 34]) caja(e.x0 + x - 0.1, e.x0 + x + 0.1, e.y0 - 7.3, e.y0 - 7.1, 0, 2.3, M.blanco);
  }
  { // gimnasio: nave blanca, banda de ventanas altas al sur, techo claro
    const e = SEDE.gimnasio;
    caja(e.x0, e.x1, e.y0, e.y1, 0, e.alto, M.blanco);
    fachada(e.x0 + 2, e.x1 - 2, e.y0, e.alto - 3.6, e.alto - 0.6, ventanas(28, 2));
    caja(e.x0 - 0.8, e.x1 + 0.8, e.y0 - 1, e.y1 + 0.8, e.alto, e.alto + 0.4, M.techo);
  }
  { // gradería INTER BOGOTÁ: primer piso abierto con pilares, segundo piso blanco con franja negra y balcón al sur
    const e = SEDE.graderia;
    caja(e.x0, e.x1, e.y0 + 3, e.y1, 0, 3.2, M.beige);
    caja(e.x0, e.x1, e.y0, e.y1, 0, 0.12, M.piso, false);
    for (let x = e.x0 + 1; x < e.x1; x += 7) caja(x, x + 1.2, e.y0, e.y0 + 1, 0, 3.4, M.beige);
    caja(e.x0, e.x1, e.y0 - 2.2, e.y1, 3.2, 3.45, M.concreto);
    caja(e.x0, e.x1, e.y0 + 0.3, e.y1, 3.45, e.alto, M.blanco);
    const banda = tex(2048, 128, (g, w, h) => { g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515'; g.fillRect(0, h * 0.62, w, h * 0.24); g.font = '700 70px Owners, sans-serif'; g.textBaseline = 'middle'; g.fillText('INTER BOGOTÁ', w * 0.44, h * 0.32); });
    fachada(e.x0, e.x1, e.y0 + 0.3, 3.45, e.alto, banda);
    caja(e.x0, e.x1, e.y0 - 2.2, e.y0 - 2.1, 3.45, 4.5, M.negro, false);
    caja(e.x0 - 0.5, e.x1 + 0.5, e.y0 - 2.6, e.y1 + 0.5, e.alto, e.alto + 0.3, M.negro);
    // la canchita al sur de la gradería con su arco chico
    caja(e.x0 + 2, e.x1 - 2, -42, -8, 0, 0.05, new THREE.MeshStandardMaterial({ color: 0x5f9440, roughness: 1 }), false);
    tubo(P(140 - 1.5, -16, 0), P(140 - 1.5, -16, 1.5)); tubo(P(140 + 1.5, -16, 0), P(140 + 1.5, -16, 1.5)); tubo(P(140 - 1.5, -16, 1.5), P(140 + 1.5, -16, 1.5));
  }

  // ---------- árboles (instanciados): bordes de la sede, jardín del administrativo y la hilera del oriente
  {
    const puntos = [];
    const libre = (x, y) => {
      if (x > -14 && x < 186 && y > -46 && y < 24) return false;
      if (x > BORDE.x0 - 10 && x < BORDE.x1 + 10 && y > BORDE.y0 - 10 && y < BORDE.y1 + 10) return false;
      if (x > -64 && x < 4 && y > -72 && y < -26) return false;
      return true;
    };
    for (let i = 0; i < 2600; i++) {
      const x = -320 + azar() * 980, y = -460 + azar() * 760;
      // el conjunto (edificios, prado del frente y canchas) queda despejado; detrás de los edificios, prado con pocos árboles
      const dentro = x > -30 && x < Math.max(BORDE.x1, 186) + 22 && y > BORDE.y0 - 24 && y < 30;
      const prado = !dentro && x > -30 && x < 186 && y >= 30 && y < 95;
      if (!libre(x, y) || dentro || azar() < (prado ? 0.85 : 0.55)) continue;
      puntos.push([x, y, 2.6 + azar() * 3]);
    }
    for (let i = 0; i < 18; i++) { const x = -16 + azar() * 10, y = -30 + azar() * 30; puntos.push([x, y, 2.2 + azar() * 2.2]); }
    // cada árbol: tres copas que se montan (como en el estadio) para que no parezcan bolas
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const copas = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), puntos.length * 3);
    const tronco = new THREE.CylinderGeometry(0.14, 0.24, 1, 6); tronco.translate(0, 0.5, 0);
    const troncos = new THREE.InstancedMesh(tronco, new THREE.MeshStandardMaterial({ color: 0x4b3a2a, roughness: 1 }), puntos.length);
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color();
    puntos.forEach(([x, y, r], k) => {
      const alto = r * 1.7 + 3;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), azar() * 6.28);
      col.setHSL(0.24 + azar() * 0.07, 0.34 + azar() * 0.16, 0.16 + azar() * 0.08);
      for (let j = 0; j < 3; j++) {
        const ang = azar() * 6.28, d = j ? r * (0.45 + azar() * 0.25) : 0, f = j ? 0.62 + azar() * 0.2 : 1;
        sc.set(r * f, r * f * (0.78 + azar() * 0.3), r * f);
        mm.compose(P(x + Math.cos(ang) * d, y + Math.sin(ang) * d, alto - r * 0.4 + (j ? r * 0.35 : 0)), q, sc);
        copas.setMatrixAt(k * 3 + j, mm); copas.setColorAt(k * 3 + j, col.clone().offsetHSL(0, 0, (azar() - 0.5) * 0.05));
      }
      sc.set(1, alto - r * 0.6, 1); mm.compose(P(x, y, 0), q, sc); troncos.setMatrixAt(k, mm);
    });
    copas.castShadow = copas.receiveShadow = true; troncos.castShadow = true;
    escena.add(copas, troncos);
  }

  // ---------- espacios publicitarios: 6 vallas de 6 × 6 m por cancha, colgadas en su malla (detrás del arco oriental) mirando a la cancha
  const espacios = [], zonas = [], resaltes = crearResaltes();
  const { lado, base } = SEDE.valla;
  for (const c of SEDE.canchas) for (const v of vallasDe(c.n)) {
    const m = crearEspacio({ id: v.id, centro: P(v.x - 0.15, v.y, base + lado / 2), normal: new THREE.Vector3(-1, 0, 0), ancho: lado, alto: lado, numero: `${c.n}.${v.k}`, medida: '6 × 6 m', tipo: 'valla' });
    m.userData.cancha = c.n; espacios.push(m); escena.add(m);
  }
  // zonas que se señalan con el mouse
  const zona = (id, x0, x1, y0, y1, h) => { const z = crearZona({ id, centro: P((x0 + x1) / 2, (y0 + y1) / 2, h / 2), tam: new THREE.Vector3(x1 - x0, h, y1 - y0) }); zonas.push(z.caza); escena.add(z.caza, z.luz); };
  { const e = SEDE.admin; zona('administrativa', e.x0 - 5, e.x1 + 1, e.y0 - 8, e.y1 + 1, e.alto + 1.5); }
  { const e = SEDE.gimnasio; zona('gimnasio', e.x0 + 1, e.x1, e.y0 - 1, e.y1 + 1, e.alto + 1.2); }
  { const e = SEDE.graderia; zona('graderia', e.x0, e.x1 + 1, e.y0 - 3, e.y1 + 1, e.alto + 1); }
  for (const c of SEDE.canchas) zona('cancha-' + c.n, c.cx - c.largo / 2 - 3, c.cx + c.largo / 2 + 3, c.cy - c.ancho / 2 - 3, c.cy + c.ancho / 2 + 3, 1.2);

  // ---------- vistas: cada una es también la cámara desde la que se hizo su foto (Higgsfield) y se proyecta
  // sobre la maqueta; al llegar a la vista se ve la foto tal cual, y en el vuelo la maqueta va vestida con ellas
  const CAMS = {
    // general, cenital y canchas: hay que rehacer sus imágenes con las canchas al frente (null = sin imagen, maqueta)
    // vistas orientadas como el plano de Julián: el administrativo a la izquierda y las canchas hacia la derecha
    cenital: [[83, -188, 340], [84, -188, 0], 40, null],
    general: [[-110, -190, 280], [80, -190, 0], 42, null],
    // administrativo y gradería: al llegar se ven sus fotos reales de dron (datos.js), así que aquí van sin imagen IA
    administrativa: [[-14, -58, 18], [20, -6, 5], 44, null],
    gimnasio: [[60, -58, 18], [80, 2, 5], 42, 'gimnasio.jpg'],
    graderia: [[118, -58, 14], [150, 0, 4], 42, null],
    canchas: [[-90, -226, 190], [85, -226, 0], 42, null],
    // cada cancha se mira desde adentro hacia su malla (cancha.jpg era de la distribución vieja: hay que rehacerla)
    ...Object.fromEntries(SEDE.canchas.map((c) => ['cancha-' + c.n, [[c.cx + 2, c.cy + 3, 12], [c.mx, c.cy, 4.5], 42, null]])),
  };
  const V = (pos, mira, fov = 40) => ({ pos: P(...pos), mira: P(...mira), fov });
  const vistas = Object.fromEntries(Object.entries(CAMS).map(([k, [pos, mira, fov]]) => [k, V(pos, mira, fov)]));
  // cada valla se mira acercándose por la misma línea de la foto de su cancha, para que la foto proyectada no se deforme
  for (const c of SEDE.canchas) for (const v of vallasDe(c.n)) {
    const [pc] = CAMS['cancha-' + c.n], t = [v.x, v.y, base + lado / 2 - 0.6], k = 0.42;
    vistas[v.id] = V(pc.map((a, i) => a + (t[i] - a) * k), t, 34);
  }
  const proy = crearProyeccion({
    renderer, escena, P, base: new URL('../media/sede-3d/', import.meta.url), borde: 0.003,
    fondo: !!CAMS.cenital[3], desvanecer: !CAMS.cenital[3],
    proyectores: Object.values(CAMS).filter((c) => c[3]).map(([pos, mira, fov, foto]) => ({ foto, pos, mira, fov })),
  });
  if (!globalThis.SIN_FOTOS) { proy.parchearEscena(); proy.profundidades(); }
  const anclas = {
    administrativa: P(18, -4, SEDE.admin.alto + 3), gimnasio: P(74, 3, SEDE.gimnasio.alto + 3), graderia: P(143, 3, SEDE.graderia.alto + 3),
    ...Object.fromEntries(SEDE.canchas.map((c) => ['cancha-' + c.n, P(c.cx, c.cy, 2)])),
    ...Object.fromEntries(espacios.map((m) => [m.userData.id, m.position.clone().add(new THREE.Vector3(0, lado / 2 + 1.2, 0))])),
  };

  return armar({ renderer, escena, camara, controles, lienzo, vistas, espacios, zonas, resaltes, anclas, antesDeRender: (cam) => proy.actualizar(cam) });
}

