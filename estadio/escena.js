// Estadio Metropolitano de Techo en three.js — paso 1 del método: el estadio en código.
// Cada silla es una instancia de un solo InstancedMesh y sabe su tribuna, bloque, fila y número.
// Copia adaptada de jdelab22-crypto/estadio-techo (assets/estadio.js) para la página de espacios:
// sin la interfaz de la boletería y con los espacios publicitarios (vallas, LED, dummies) encima.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crearProyeccion } from './proyeccion.js';
import {
  CANCHA, PASTO, FRANJA, SEGMENTOS, TRIBUNAS, TORRES, ALTO_TORRE, BANCOS, ANEXOS, GIRO_NORTE,
  SIN_ARBOLES, CAMARAS,
} from './datos.js';
import { crearEspacio, crearZona, crearResaltes, armar, esquinas } from '../motor.js';
import { crearJugadores, crearBalon, partido, crearPublico, crearHaz } from '../vida.js';

// ---------- utilidades de coordenadas (x local, y local, altura) → three (X, Y arriba, Z = -y)
const P = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const D = (x, y) => new THREE.Vector3(x, 0, -y); // dirección horizontal
const ARRIBA = new THREE.Vector3(0, 1, 0);
const azar = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();


export async function crear(lienzo) {
  const noche = { value: 0 }; // 0 = de día, vacío; 1 = partido de noche (lo comparten la foto proyectada, el cielo, la gente y las luces)
  let proy = null; // fotos de Higgsfield proyectadas sobre el 3D (ver proyeccion.js)
  // ---------- escena
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.62;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // todo es estático: la sombra se calcula una vez

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 1, 0.3, 60000);
  const controles = new OrbitControls(camara, lienzo);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.maxPolarAngle = Math.PI * 0.495;
  controles.minDistance = 4;
  controles.maxDistance = 1400;

  // Cielo y sol de media tarde, entrando desde el occidente (detrás de las tribunas techadas).
  const cielo = new Sky();
  cielo.scale.setScalar(45000);
  const u = cielo.material.uniforms;
  u.turbidity.value = 3; u.rayleigh.value = 2.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 24), THREE.MathUtils.degToRad(-115));
  u.sunPosition.value.copy(dirSol);
  // el cielo que se ve es un domo con degradado claro (el Sky de three se pone casi negro hacia arriba, y en el
  // celular de pie, con más ángulo vertical, se veía una franja negra); el Sky solo da la luz del entorno
  const domo = new THREE.Mesh(new THREE.SphereGeometry(40000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { uNoche: noche, horizonte: { value: new THREE.Color('#d3dde6') }, cenit: { value: new THREE.Color('#8fb1d2') } },
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uNoche; uniform vec3 horizonte; uniform vec3 cenit; varying vec3 vD; void main() { float t = clamp(vD.y * 1.6, 0.0, 1.0); vec3 dia = mix(horizonte, cenit, pow(t, 0.7)), osc = mix(vec3(0.115, 0.13, 0.19), vec3(0.018, 0.024, 0.05), pow(t, 0.5)); gl_FragColor = vec4(mix(dia, osc, uNoche), 1.0); }',
  }));
  domo.userData.sinFoto = true; domo.userData.sinProfundidad = true; domo.renderOrder = -10;
  escena.add(domo);

  const pmrem = new THREE.PMREMGenerator(renderer);
  {
    const e = new THREE.Scene(); const c = new Sky(); c.scale.setScalar(3000);
    Object.assign(c.material.uniforms.sunPosition.value, dirSol);
    ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG'].forEach(k => (c.material.uniforms[k].value = u[k].value));
    e.add(c);
    escena.environment = pmrem.fromScene(e, 0.04).texture;
    escena.environmentIntensity = 0.55;
  }

  const sol = new THREE.DirectionalLight(0xfff1dc, 3.1);
  sol.position.copy(dirSol).multiplyScalar(300);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 700 });
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.04;
  escena.add(sol, sol.target);
  escena.add(new THREE.HemisphereLight(0xcfe3ff, 0x4a5a3a, 0.55));
  escena.fog = new THREE.Fog(0xb9c8d6, 900, 26000);

  // ---------- materiales
  const M = {
    concreto: new THREE.MeshStandardMaterial({ color: 0xb7b2a8, roughness: 0.92 }),
    concretoOscuro: new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 0.95 }),
    escalera: new THREE.MeshStandardMaterial({ color: 0xe7c321, roughness: 0.7 }),
    acero: new THREE.MeshStandardMaterial({ color: 0xd9dcdd, roughness: 0.45, metalness: 0.6 }),
    aceroOscuro: new THREE.MeshStandardMaterial({ color: 0x6d7275, roughness: 0.5, metalness: 0.5 }),
    vidrio: new THREE.MeshPhysicalMaterial({ color: 0x2a3a44, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 1.6 }),
    blanco: new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.6 }),
    sintetico: new THREE.MeshStandardMaterial({ color: 0x1c2a22, roughness: 0.95 }),
    baranda: new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.4, metalness: 0.7 }),
    amarillo: new THREE.MeshStandardMaterial({ color: 0xe9bf1a, roughness: 0.45, metalness: 0.3 }),
    malla: new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
    lona: new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.75, side: THREE.DoubleSide }),
    concretoTecho: new THREE.MeshStandardMaterial({ color: 0xdcd9d2, roughness: 0.85 }),
    pantalla: new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.25, metalness: 0.2 }),
    torre: new THREE.MeshStandardMaterial({ color: 0xd9dbd8, roughness: 0.5, metalness: 0.5 }),
  };

  // ---------- texturas dibujadas
  function texturaCanvas(w, h, dibujar, repetir) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    dibujar(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }

  function texturaPasto() {
    const ppm = 18, W = (PASTO.x1 - PASTO.x0) * ppm, H = (PASTO.y1 - PASTO.y0) * ppm;
    return texturaCanvas(W, H, (g) => {
      const X = (x) => (x - PASTO.x0) * ppm, Y = (y) => (PASTO.y1 - y) * ppm;
      // franjas de corte a lo ancho (como en el satélite)
      const franjas = 18, alto = (PASTO.y1 - PASTO.y0) / franjas;
      for (let i = 0; i < franjas; i++) {
        g.fillStyle = i % 2 ? '#3d7a2e' : '#346c27';
        g.fillRect(0, i * alto * ppm, W, alto * ppm + 1);
      }
      // grano
      const img = g.getImageData(0, 0, W, H), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.6; }
      g.putImageData(img, 0, 0);
      // líneas
      g.strokeStyle = 'rgba(245,245,240,.92)'; g.fillStyle = 'rgba(245,245,240,.92)';
      g.lineWidth = 0.12 * ppm;
      const a = CANCHA.ancho / 2, l = CANCHA.largo / 2, cx = CANCHA.cx, cy = CANCHA.cy;
      const rect = (x0, y0, x1, y1) => g.strokeRect(X(cx + x0), Y(cy + y1), (x1 - x0) * ppm, (y1 - y0) * ppm);
      rect(-a, -l, a, l);
      g.beginPath(); g.moveTo(X(cx - a), Y(cy)); g.lineTo(X(cx + a), Y(cy)); g.stroke();
      g.beginPath(); g.arc(X(cx), Y(cy), 9.15 * ppm, 0, Math.PI * 2); g.stroke();
      const punto = (x, y) => { g.beginPath(); g.arc(X(x), Y(y), 0.2 * ppm, 0, Math.PI * 2); g.fill(); };
      punto(cx, cy);
      for (const s of [1, -1]) {
        rect(-20.16, s > 0 ? l - 16.5 : -l, 20.16, s > 0 ? l : -l + 16.5);
        rect(-9.16, s > 0 ? l - 5.5 : -l, 9.16, s > 0 ? l : -l + 5.5);
        punto(cx, cy + s * (l - 11));
        // medialuna del área
        g.save(); g.beginPath(); g.rect(0, s > 0 ? Y(cy + l - 16.5) : 0, W, s > 0 ? H : Y(cy - l + 16.5)); g.clip();
        g.beginPath(); g.arc(X(cx), Y(cy + s * (l - 11)), 9.15 * ppm, 0, Math.PI * 2); g.stroke(); g.restore();
        for (const e of [-1, 1]) { g.beginPath(); g.arc(X(cx + e * a), Y(cy + s * l), 1 * ppm, 0, Math.PI * 2); g.stroke(); }
      }
    });
  }

  function texturaLamina(color) {
    // lámina corrugada: ondas finas a lo largo de la caída del techo
    return texturaCanvas(64, 512, (g, w, h) => {
      const c = new THREE.Color(color);
      for (let x = 0; x < w; x++) {
        const k = 0.82 + 0.18 * Math.sin((x / w) * Math.PI * 2 * 4);
        g.fillStyle = `rgb(${(c.r * 255 * k) | 0},${(c.g * 255 * k) | 0},${(c.b * 255 * k) | 0})`;
        g.fillRect(x, 0, 1, h);
      }
      g.globalAlpha = 0.08; g.fillStyle = '#000';
      for (let i = 0; i < 40; i++) g.fillRect(0, Math.random() * h, w, Math.random() * 6);
    }, true);
  }

  function texturaValla() {
    return texturaCanvas(2048, 64, (g, w, h) => {
      g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff'; g.font = '700 40px "Owners", "Hanken Grotesk", sans-serif'; g.textBaseline = 'middle';
      const textos = ['INTERNACIONAL DE BOGOTÁ', 'BOLETAS EN INTERBOGOTA.COM', 'INTER BOGOTÁ'];
      let x = 30, i = 0;
      while (x < w) { const t = textos[i++ % textos.length]; g.fillText(t, x, h / 2 + 2); x += g.measureText(t).width + 90; }
    }, true);
  }

  // ---------- suelo satelital + árboles
  const cargador = new THREE.TextureLoader();
  const LADO_SUELO = 520;
  const suelo = new THREE.Mesh(
    new THREE.PlaneGeometry(LADO_SUELO, LADO_SUELO),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 1 }),
  );
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  escena.add(suelo);
  // tierra más allá del satélite, para que no se vea el borde desde lejos
  const tierra = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 1 }));
  tierra.rotation.x = -Math.PI / 2; tierra.position.y = -1.5; escena.add(tierra);

  cargador.load(new URL('../media/estadio-3d/suelo.jpg', import.meta.url).href, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    suelo.material.map = t; suelo.material.needsUpdate = true;
    sembrarArboles(t.image);
  });

  function sembrarArboles(img) {
    const N = LADO_SUELO, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data;
    const fuera = (x, y) => SIN_ARBOLES.some(z => x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1);
    const puntos = [];
    const paso = 4.2;
    for (let y = -N / 2 + 4; y < N / 2 - 4; y += paso) {
      for (let x = -N / 2 + 4; x < N / 2 - 4; x += paso) {
        const jx = x + (azar() - 0.5) * paso, jy = y + (azar() - 0.5) * paso;
        if (fuera(jx, jy)) continue;
        const i = Math.floor(N / 2 - jy) * N + Math.floor(jx + N / 2);
        const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], l = (r + gg + b) / 3;
        // copa de árbol: verde oscuro y con textura (las copas tienen sombra interna, los techos no)
        const i2 = i + 2 * N, r2 = d[i2 * 4], g2 = d[i2 * 4 + 1], b2 = d[i2 * 4 + 2];
        const var_ = Math.abs(r + gg + b - r2 - g2 - b2);
        if (gg > r * 1.12 && gg > b * 1.18 && l < 70 && l > 12 && var_ > 6) puntos.push([jx, jy, l]);
      }
    }
    const copa = new THREE.IcosahedronGeometry(1, 1);
    const tronco = new THREE.CylinderGeometry(0.12, 0.2, 1, 6); tronco.translate(0, 0.5, 0);
    const mCopa = new THREE.MeshStandardMaterial({ color: 0x96985c, roughness: 0.95, flatShading: true });
    const mTronco = new THREE.MeshStandardMaterial({ color: 0x4b3a2a, roughness: 1 });
    const copas = new THREE.InstancedMesh(copa, mCopa, puntos.length * 3);
    const troncos = new THREE.InstancedMesh(tronco, mTronco, puntos.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), col = new THREE.Color();
    puntos.forEach(([x, y, l], k) => {
      const alto = 5 + azar() * 5 + (70 - l) * 0.05, radio = 1.9 + azar() * 1.4;
      q.setFromAxisAngle(ARRIBA, azar() * 6.28);
      s.set(radio, radio * (0.8 + azar() * 0.35), radio);
      col.setHSL(0.22 + azar() * 0.08, 0.32 + azar() * 0.18, 0.13 + azar() * 0.08);
      for (let j = 0; j < 3; j++) {
        const a = azar() * 6.28, r = j ? radio * (0.45 + azar() * 0.25) : 0, k3 = j ? 0.62 + azar() * 0.2 : 1;
        s.set(radio * k3, radio * k3 * (0.75 + azar() * 0.3), radio * k3);
        m.compose(P(x + Math.cos(a) * r, y + Math.sin(a) * r, alto - radio * 0.4 + (j ? radio * 0.35 : 0)), q, s);
        copas.setMatrixAt(k * 3 + j, m); copas.setColorAt(k * 3 + j, col.clone().offsetHSL(0, 0, (azar() - 0.5) * 0.04));
      }
      s.set(1, alto - radio * 0.6, 1); m.compose(P(x, y, 0), q, s); troncos.setMatrixAt(k, m);
    });
    copas.castShadow = copas.receiveShadow = true; troncos.castShadow = true;
    if (proy) { copas.userData.sinFoto = true; proy.parchear([mTronco]); requestAnimationFrame(() => proy.profundidades()); }
    escena.add(copas, troncos);
    estado.arboles = puntos.length;
  }

  // ---------- cancha
  function plano(x0, x1, y0, y1, h, mat) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat);
    m.rotation.x = -Math.PI / 2; m.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, h)); m.receiveShadow = true;
    escena.add(m); return m;
  }
  plano(-49, 45, -63, 62, 0.1, M.concretoOscuro);
  plano(FRANJA.x0, FRANJA.x1, FRANJA.y0, FRANJA.y1, 0.16, M.sintetico);
  plano(PASTO.x0, PASTO.x1, PASTO.y0, PASTO.y1, 0.2, new THREE.MeshStandardMaterial({ map: texturaPasto(), roughness: 0.88 }));

  function arco(y) {
    const s = Math.sign(y), g = new THREE.Group(), r = 0.06;
    const palo = (a, b) => {
      const v = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 10), M.blanco);
      m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(ARRIBA, v.normalize()); m.castShadow = true; g.add(m);
    };
    const w = 7.32 / 2, h = 2.44, f = 2;
    palo(P(-w, y, 0), P(-w, y, h)); palo(P(w, y, 0), P(w, y, h)); palo(P(-w, y, h), P(w, y, h));
    palo(P(-w, y + s * f, 0), P(-w, y + s * f, h * 0.8)); palo(P(w, y + s * f, 0), P(w, y + s * f, h * 0.8));
    const red = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 1 });
    const fondo = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, h * 0.8), red); fondo.position.copy(P(0, y + s * f, h * 0.4)); g.add(fondo);
    const techoRed = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, f), red); techoRed.rotation.x = -Math.PI / 2; techoRed.position.copy(P(0, y + s * f / 2, h * 0.9)); g.add(techoRed);
    escena.add(g);
  }
  arco(CANCHA.largo / 2); arco(-CANCHA.largo / 2);

  // vallas publicitarias
  {
    const mat = new THREE.MeshStandardMaterial({ map: texturaValla(), roughness: 0.6 });
    const valla = (a, b) => {
      const v = b.clone().sub(a), L = v.length(), t = mat.map.clone(); t.repeat.set(L / 32, 1); t.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.9, 0.12), [M.concretoOscuro, M.concretoOscuro, M.concretoOscuro, M.concretoOscuro, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })]);
      m.position.copy(a).add(b).multiplyScalar(0.5).setY(0.45);
      m.rotation.y = -Math.atan2(-(b.z - a.z), b.x - a.x);
      m.castShadow = true; escena.add(m);
    };
    // en las fotos no hay vallas; quedan listas para la versión con marca del Inter
    void valla;
  }

  // bancos y túneles curvos frente a la Occidental (fotos IMG_9178, IMG_9180)
  {
    const claro = new THREE.MeshPhysicalMaterial({ color: 0xe3ebe8, roughness: 0.15, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const blanco = new THREE.MeshStandardMaterial({ color: 0xf6f6f4, roughness: 0.5, side: THREE.DoubleSide });
    const sillaBanco = new THREE.MeshStandardMaterial({ color: 0xf0c419, roughness: 0.45 });
    for (const b of BANCOS) {
      const g = new THREE.Group();
      const casco = new THREE.CylinderGeometry(1.3, 1.3, b.largo, 28, 1, true, Math.PI * 0.72, Math.PI * 0.78);
      casco.rotateX(Math.PI / 2); casco.scale(1, 1.55, 1);
      const m = new THREE.Mesh(casco, b.tipo === 'blanco' ? blanco : claro); m.castShadow = b.tipo === 'blanco'; g.add(m);
      const piso = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, b.largo), M.sintetico); piso.position.y = 0.05; g.add(piso);
      if (b.tipo === 'claro') {
        const n = Math.floor(b.largo / 0.55);
        const filaSillas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.5, 0.45), sillaBanco, n);
        const mm = new THREE.Matrix4();
        for (let i = 0; i < n; i++) { mm.makeTranslation(-0.6, 0.5, -b.largo / 2 + 0.3 + i * 0.55); filaSillas.setMatrixAt(i, mm); }
        g.add(filaSillas);
      }
      g.position.copy(P(-41.6, b.y)); escena.add(g);
    }
  }

  // ---------- tribunas
  const silla = (() => {
    const asiento = new THREE.BoxGeometry(0.44, 0.07, 0.4); asiento.translate(0, 0.43, -0.02);
    const espaldar = new THREE.BoxGeometry(0.44, 0.4, 0.06); espaldar.rotateX(-0.14); espaldar.translate(0, 0.68, 0.19);
    const pata = new THREE.BoxGeometry(0.08, 0.4, 0.08); pata.translate(0, 0.2, 0.05);
    return mergeGeometries([asiento, espaldar, pata]);
  })();

  const sillas = []; // {seg, tribuna, bandeja, bloque, fila, numero, pos, normal}
  const piezasConcreto = [], piezasEscalera = [], piezasBaranda = [], piezasAmarillo = [], piezasMalla = [], piezasTecho = [], piezasPalco = [];

  function marco(seg) {
    const A = new THREE.Vector2(...seg.A), B = new THREE.Vector2(...seg.B);
    const uu = B.clone().sub(A), L = uu.length(); uu.normalize();
    const n = new THREE.Vector2(-uu.y, uu.x);
    const medio = A.clone().add(B).multiplyScalar(0.5);
    if (n.dot(medio) < 0) n.negate();
    // punto local (s a lo largo, d hacia atrás, h altura) → mundo
    const enMundo = (s, d, h) => P(A.x + uu.x * s + n.x * d, A.y + uu.y * s + n.y * d, h);
    return { A, B, u: uu, n, L, enMundo, u3: D(uu.x, uu.y), n3: D(n.x, n.y) };
  }

  function perfil(seg) {
    // filas con (d inicio de la huella, altura de la huella), y el contorno del graderío
    const filas = []; let d = 0, h = seg.base;
    seg.bandejas.forEach((b, ib) => {
      if (b.salto) { d += b.salto; }
      if (b.subida) { h += b.subida; }
      for (let i = 0; i < b.filas; i++) { h += b.contra; filas.push({ d, h, huella: b.huella, bandeja: ib, fila: i + 1 }); d += b.huella; }
    });
    return { filas, fondo: d, alto: h, atras: d + 2.25 };
  }

  function extruirPerfil(seg, mf, pf, s0, s1, mat, lista) {
    const forma = new THREE.Shape();
    forma.moveTo(0, 0); forma.lineTo(0, seg.base);
    let dPrev = 0, hPrev = seg.base;
    for (const f of pf.filas) {
      if (f.d > dPrev + 1e-3) { forma.lineTo(f.d, hPrev); } // pasillo de bandeja
      forma.lineTo(f.d, f.h); forma.lineTo(f.d + f.huella, f.h);
      dPrev = f.d + f.huella; hPrev = f.h;
    }
    // pasillo de remate de 2 m y muro bajo al fondo (la baranda amarilla va encima)
    forma.lineTo(pf.fondo + 2, pf.alto); forma.lineTo(pf.fondo + 2, pf.alto + 0.35);
    forma.lineTo(pf.atras, pf.alto + 0.35); forma.lineTo(pf.atras, 0);
    forma.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(forma, { depth: s1 - s0, bevelEnabled: false, curveSegments: 1 });
    // ejes: forma.x → n, forma.y → arriba, extrusión → u
    const m4 = new THREE.Matrix4().makeBasis(mf.n3, ARRIBA, mf.u3);
    let origen = mf.enMundo(s0, 0, 0);
    if (m4.determinant() < 0) { m4.makeBasis(mf.n3, ARRIBA, mf.u3.clone().negate()); origen = mf.enMundo(s1, 0, 0); }
    m4.setPosition(origen);
    geo.applyMatrix4(m4);
    lista.push(geo);
    return geo;
  }

  function caja(lista, centro, tam, quat) {
    const g = new THREE.BoxGeometry(tam.x, tam.y, tam.z);
    g.applyMatrix4(new THREE.Matrix4().compose(centro, quat, new THREE.Vector3(1, 1, 1)));
    lista.push(g);
  }

  function baranda(mf, q, d, h, L) {
    for (const k of [0.5, 1.05]) caja(piezasAmarillo, mf.enMundo(L / 2, d, h + k), new THREE.Vector3(L, 0.07, 0.07), q);
    for (let s = 0; s <= L + 0.01; s += 1.8) caja(piezasAmarillo, mf.enMundo(Math.min(s, L), d, h + 0.55), new THREE.Vector3(0.06, 1.1, 0.06), q);
  }

  function construirSegmento(seg) {
    const mf = marco(seg), pf = perfil(seg);
    extruirPerfil(seg, mf, pf, 0, mf.L, M.concreto, piezasConcreto);
    // orientación con +Z local hacia atrás (n) y +X a lo largo (u)
    const base = new THREE.Matrix4().makeBasis(mf.u3, ARRIBA, mf.n3);
    const qSeg = new THREE.Quaternion().setFromRotationMatrix(base.determinant() > 0 ? base : new THREE.Matrix4().makeBasis(mf.u3.clone().negate(), ARRIBA, mf.n3));

    // escaleras pintadas en cada pasillo
    const anchoPasillo = 1.4;
    for (const p of seg.pasillos) {
      for (const f of pf.filas) {
        // dos peldaños por fila, pintados en huella y contrahuella (desde la cancha se ven las franjas amarillas)
        const c = (pf.filas[pf.filas.indexOf(f) - 1]?.h ?? seg.base);
        const r = f.h - c;
        // peldaño intermedio, apoyado en la huella de la fila anterior
        caja(piezasEscalera, mf.enMundo(p, f.d - f.huella / 4, c + r / 4), new THREE.Vector3(anchoPasillo, r / 2, f.huella / 2), qSeg);
        // pintura sobre la huella y la mitad alta de la contrahuella
        caja(piezasEscalera, mf.enMundo(p, f.d + f.huella / 2 - 0.01, f.h - r / 4 + 0.01), new THREE.Vector3(anchoPasillo, r / 2 + 0.02, f.huella + 0.02), qSeg);
      }
      // baranda central del pasillo
      const f0 = pf.filas[0], f1 = pf.filas[pf.filas.length - 1];
      const a = mf.enMundo(p, f0.d, f0.h + 1.0), b = mf.enMundo(p, f1.d + f1.huella, f1.h + 1.0);
      const v = b.clone().sub(a), g = new THREE.CylinderGeometry(0.03, 0.03, v.length(), 6);
      g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(ARRIBA, v.normalize()), new THREE.Vector3(1, 1, 1)));
      piezasBaranda.push(g);
    }
    // frente: malla oscura en las tribunas abiertas, baranda amarilla en las techadas (como en las fotos)
    if (seg.techo) baranda(mf, qSeg, -0.1, seg.base, mf.L);
    else {
      caja(piezasMalla, mf.enMundo(mf.L / 2, -0.25, seg.base + 1.25), new THREE.Vector3(mf.L, 2.5, 0.02), qSeg);
      for (let s = 0; s <= mf.L; s += 3) caja(piezasBaranda, mf.enMundo(s, -0.25, seg.base + 1.25), new THREE.Vector3(0.08, 2.5, 0.08), qSeg);
    }
    if (seg.barandaAtras) baranda(mf, qSeg, pf.atras - 0.15, pf.alto + 0.35, mf.L);

    // sillas: bloques entre pasillos
    const cortes = [0, ...seg.pasillos.map(p => [p - anchoPasillo / 2, p + anchoPasillo / 2]).flat(), mf.L];
    const bloques = [];
    for (let i = 0; i < cortes.length; i += 2) if (cortes[i + 1] - cortes[i] > 1.4) bloques.push([cortes[i] + 0.3, cortes[i + 1] - 0.3]);
    for (const f of pf.filas) {
      bloques.forEach(([s0, s1], ib) => {
        const n = Math.floor((s1 - s0) / 0.5), sobra = (s1 - s0) - n * 0.5;
        for (let k = 0; k < n; k++) {
          const s = s0 + sobra / 2 + 0.25 + k * 0.5;
          sillas.push({
            seg: seg.id, tribuna: seg.tribuna, bandeja: f.bandeja, bloque: ib + (seg.bloqueInicio ?? 1), fila: f.fila, numero: k + 1,
            s, filaSeg: pf.filas.indexOf(f), filasSeg: pf.filas.length, L: mf.L,
            pos: mf.enMundo(s, f.d + f.huella * 0.42, f.h), q: qSeg,
          });
        }
      });
    }

    // edificio detrás + palcos + techo
    let dAtras = pf.atras;
    if (seg.edificio) {
      const fondo = seg.edificio.fondo;
      caja(piezasConcreto, mf.enMundo(mf.L / 2, dAtras + fondo / 2, pf.alto / 2 + 0.55), new THREE.Vector3(mf.L, pf.alto + 1.1, fondo), qSeg);
    }
    if (seg.palco) {
      const { fondo, alto, cajas } = seg.palco, h0 = pf.alto + 1.1;
      const piso = new THREE.Mesh(new THREE.BoxGeometry(mf.L, 0.3, fondo), M.concretoOscuro);
      piso.position.copy(mf.enMundo(mf.L / 2, dAtras + fondo / 2, h0 + 0.15)); piso.quaternion.copy(qSeg);
      const vidrio = new THREE.Mesh(new THREE.BoxGeometry(mf.L - 1, alto - 0.4, fondo - 0.4), M.vidrio);
      vidrio.position.copy(mf.enMundo(mf.L / 2, dAtras + fondo / 2, h0 + 0.3 + (alto - 0.4) / 2)); vidrio.quaternion.copy(qSeg);
      const losa = new THREE.Mesh(new THREE.BoxGeometry(mf.L, 0.35, fondo + 0.6), M.concretoOscuro);
      losa.position.copy(mf.enMundo(mf.L / 2, dAtras + fondo / 2 - 0.3, h0 + alto)); losa.quaternion.copy(qSeg);
      [piso, losa].forEach(o => { o.castShadow = o.receiveShadow = true; escena.add(o); });
      escena.add(vidrio);
      for (let i = 0; i <= cajas; i++) {
        const sDiv = 0.5 + (mf.L - 1) * i / cajas;
        caja(piezasBaranda, mf.enMundo(sDiv, dAtras + 0.25, h0 + alto / 2), new THREE.Vector3(0.12, alto - 0.3, 0.12), qSeg);
        // división entre palcos y muro del fondo
        caja(piezasPalco, mf.enMundo(sDiv, dAtras + fondo / 2 + 0.3, h0 + 0.3 + (alto - 0.6) / 2), new THREE.Vector3(0.12, alto - 0.6, fondo - 0.8), qSeg);
      }
      caja(piezasPalco, mf.enMundo(mf.L / 2, dAtras + fondo - 0.1, h0 + alto / 2), new THREE.Vector3(mf.L, alto, 0.2), qSeg);
      // dos filas de sillas de cuero por palco, mirando a la cancha
      const ancho = (mf.L - 1) / cajas, sillasPalco = [];
      for (let k = 0; k < cajas; k++) for (let fila = 0; fila < 2; fila++) for (let j = 0; j < 4; j++) {
        const sx = 0.5 + ancho * k + ancho * (j + 0.5) / 4;
        sillasPalco.push(mf.enMundo(sx, dAtras + 1.4 + fila * 1.3, h0 + 0.3 + fila * 0.35));
      }
      const geoSillon = new THREE.BoxGeometry(0.62, 0.9, 0.62); geoSillon.translate(0, 0.45, 0);
      const sillones = new THREE.InstancedMesh(geoSillon, new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.55 }), sillasPalco.length);
      sillasPalco.forEach((pp, k) => sillones.setMatrixAt(k, new THREE.Matrix4().compose(pp, qSeg, new THREE.Vector3(1, 1, 1))));
      sillones.castShadow = true; escena.add(sillones);
      estado.palcos = cajas;
      palcoInfo = { mf, dAtras, h0, alto, cajas, L: mf.L };
    }
    if (seg.techo) {
      const t = seg.techo, d0 = t.desde, d1 = pf.atras + (seg.edificio ? seg.edificio.fondo : 0);
      const prof = d1 - d0, largo = mf.L + 2;
      const pendiente = Math.atan2(t.fondo - t.frente, prof), largoCaida = Math.hypot(prof, t.fondo - t.frente);
      const qTecho = qSeg.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pendiente));
      const enTecho = (geo, s, dLocal, abajo) => {
        // dLocal: 0 = frente del techo; abajo: metros bajo la cara de la losa
        geo.translate(0, -abajo, dLocal - largoCaida / 2);
        geo.applyMatrix4(new THREE.Matrix4().compose(mf.enMundo(s, (d0 + d1) / 2, (t.frente + t.fondo) / 2), qTecho, new THREE.Vector3(1, 1, 1)));
        return geo;
      };
      if (t.tipo === 'concreto') {
        // losa en voladizo con nervios por debajo y un canto grueso al frente (fotos IMG_9176 y video)
        piezasTecho.push(enTecho(new THREE.BoxGeometry(largo, 0.4, largoCaida), mf.L / 2, largoCaida / 2, 0));
        for (let s = -1 + t.nervios / 2; s < mf.L + 1; s += t.nervios) {
          piezasTecho.push(enTecho(new THREE.BoxGeometry(0.28, 0.85, largoCaida - 0.4), s, largoCaida / 2 + 0.2, 0.6));
        }
        piezasTecho.push(enTecho(new THREE.BoxGeometry(largo, 1.15, 0.45), mf.L / 2, 0.22, 0.38));
        for (let s = 0; s <= mf.L; s += t.nervios * 2) caja(piezasConcreto, mf.enMundo(s, d1 - 0.5, t.fondo / 2), new THREE.Vector3(0.6, t.fondo, 0.6), qSeg);
      } else {
        // lona blanca tensada en vanos, festoneada al frente, con mástiles atrás (video, cuadro 2)
        const vanos = t.vanos, nx = 10, nd = 12, pos = [], idx = [];
        for (let v = 0; v < vanos; v++) {
          const sA = -1 + largo * v / vanos, sB = -1 + largo * (v + 1) / vanos, base = pos.length / 3;
          for (let j = 0; j <= nd; j++) for (let i = 0; i <= nx; i++) {
            const a = i / nx, dn = j / nd, sv = sA + (sB - sA) * a, dd = d0 + prof * dn;
            const comba = Math.sin(Math.PI * a) * (1.5 * (1 - dn) + 0.35);
            const p = mf.enMundo(sv, dd, t.frente + (t.fondo - t.frente) * dn - comba + Math.sin(Math.PI * dn) * 0.6);
            pos.push(p.x, p.y, p.z);
          }
          for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) {
            const k = base + j * (nx + 1) + i; idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
          }
          const m0 = mf.enMundo(sA, d1 - 0.4, 0), mt = mf.enMundo(sA, d1 - 0.4, t.fondo + 4);
          const mastil = new THREE.CylinderGeometry(0.22, 0.3, t.fondo + 4, 8); mastil.translate(m0.x, (t.fondo + 4) / 2, m0.z); piezasBaranda.push(mastil);
          const f = mf.enMundo(sA, d0, t.frente + 0.3), v3 = f.clone().sub(mt);
          const cable = new THREE.CylinderGeometry(0.03, 0.03, v3.length(), 4);
          cable.applyMatrix4(new THREE.Matrix4().compose(mt.clone().add(f).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(ARRIBA, v3.normalize()), new THREE.Vector3(1, 1, 1)));
          piezasBaranda.push(cable);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const lona = new THREE.Mesh(g, M.lona); lona.castShadow = lona.receiveShadow = true; lona.userData.techo = true; escena.add(lona);
      }
      // muro trasero: cierra la tribuna desde el piso hasta la lámina
      caja(piezasConcreto, mf.enMundo(mf.L / 2, d1 + 0.15, t.fondo / 2), new THREE.Vector3(mf.L, t.fondo, 0.3), qSeg);
    }
    // huella de la tribuna (vista desde arriba): del frente hasta el fondo del techo o del graderío
    const fondoHuella = seg.techo ? pf.atras + (seg.edificio ? seg.edificio.fondo : 0) : pf.atras;
    const altoHuella = seg.techo ? seg.techo.fondo + 1.5 : pf.alto + 1.5;
    huellas.push({ tribuna: seg.tribuna, puntos: [[-0.8, -0.6], [mf.L + 0.8, -0.6], [mf.L + 0.8, fondoHuella + 0.3], [-0.8, fondoHuella + 0.3]].map(([s2, d]) => mf.enMundo(s2, d, altoHuella)) });
    return { mf, pf };
  }

  const huellas = [];
  let palcoInfo = null;
  const estado = { sillas: 0, arboles: 0, palcos: 0 };
  SEGMENTOS.forEach(construirSegmento);

  function unir(lista, mat, sombra = true) {
    const g = mergeGeometries(lista.map(x => x.index ? x.toNonIndexed() : x)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = sombra; m.receiveShadow = true; escena.add(m); return m;
  }
  unir(piezasConcreto, M.concreto);
  unir(piezasEscalera, M.escalera, false);
  unir(piezasBaranda, M.acero);
  unir(piezasAmarillo, M.amarillo);
  unir(piezasMalla, M.malla, false);
  unir(piezasTecho, M.concretoTecho).userData.techo = true;
  unir(piezasPalco, new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.8 }));

  // anexos
  for (const a of ANEXOS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a.x1 - a.x0, a.alto, a.y1 - a.y0), [M.concreto, M.concreto, new THREE.MeshStandardMaterial({ color: a.color, roughness: 0.6 }), M.concreto, M.concreto, M.concreto]);
    m.position.copy(P((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2, a.alto / 2)); m.castShadow = m.receiveShadow = true; escena.add(m);
  }

  // ---------- sillas en un solo InstancedMesh
  const COLORES = {
    real: {
      'norte': ['#d8cba6', '#cdbf99'], 'oriental': ['#d8cba6', '#cdbf99'],
      'occidental-norte': [['#d9606a', '#e07a83'], ['#e8c11c', '#dcb415']], 'occidental-sur': ['#ecc41c', '#ddb515'],
      letra: ['#b3413b', '#a63a33'],
    },
    inter: { todos: ['#141414', '#1d1d1d'], acento: '#f1f0ec', letra: ['#f1f0ec', '#e8e6df'] },
  };
  // máscara de letras dibujada en un lienzo: una celda por silla (0,5 m) y por fila
  const mascaras = {};
  function mascara(seg, texto, filas) {
    const k = seg.id + texto; if (mascaras[k]) return mascaras[k];
    const L = Math.hypot(seg.B[0] - seg.A[0], seg.B[1] - seg.A[1]);
    const W = Math.ceil(L / 0.5), H = filas, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = esquema === 'inter' ? `700 ${H * 1.25}px Owners, "Arial Narrow", sans-serif` : `700 ${H * 0.95}px Georgia, "Times New Roman", serif`;
    const x0 = seg.letras.desde / 0.5, x1 = seg.letras.hasta / 0.5, ancho = g.measureText(texto).width;
    // letras separadas y estiradas a lo ancho de los bloques del centro
    const paso = (x1 - x0) / texto.length;
    [...texto].forEach((l, i) => {
      g.save(); g.translate(x0 + paso * (i + 0.5), H * 0.5); g.scale(Math.min(1.6, (paso * 0.8) / (ancho / texto.length)), 1); g.fillText(l, 0, 0); g.restore();
    });
    const d = g.getImageData(0, 0, W, H).data;
    return (mascaras[k] = (s, fila) => { const x = Math.floor(s / 0.5), y = H - 1 - fila; return d[(y * W + x) * 4 + 3] > 110; });
  }
  const matSilla = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.05 });
  const malla = new THREE.InstancedMesh(silla, matSilla, sillas.length);
  malla.castShadow = true; malla.receiveShadow = true;
  {
    const m = new THREE.Matrix4(), uno = new THREE.Vector3(1, 1, 1);
    sillas.forEach((s, i) => { m.compose(s.pos, s.q, uno); malla.setMatrixAt(i, m); });
  }
  escena.add(malla);
  estado.sillas = sillas.length;
  const colorBase = new Float32Array(sillas.length * 3);
  let esquema = 'real';
  function pintarSillas() {
    const c = new THREE.Color();
    sillas.forEach((s, i) => {
      const seg = SEGMENTOS.find(x => x.id === s.seg);
      const enLetra = seg.letras && mascara(seg, seg.letras[esquema], s.filasSeg)(s.s, s.filaSeg);
      if (enLetra) { const p = COLORES[esquema].letra; c.set(azar() < 0.5 ? p[0] : p[1]); }
      else if (esquema === 'real') {
        let p = COLORES.real[s.tribuna]; if (Array.isArray(p[0])) p = p[Math.min(s.bandeja, p.length - 1)];
        c.set(azar() < 0.5 ? p[0] : p[1]);
      } else {
        // negro con blancos sueltos, como el rojo con azules del ejemplo
        c.set(azar() < 0.07 ? COLORES.inter.acento : (azar() < 0.5 ? COLORES.inter.todos[0] : COLORES.inter.todos[1]));
      }
      c.toArray(colorBase, i * 3); malla.setColorAt(i, c);
    });
    malla.instanceColor.needsUpdate = true;
    M.escalera.color.set(esquema === 'real' ? 0xe7c321 : 0xd9d6cf);
    M.amarillo.color.set(esquema === 'real' ? 0xe9bf1a : 0x1a1a1a);
  }
  pintarSillas();

  // ---------- torres de luz
  function cabezaLuces(ancho, alto, filas, cols) {
    const cabeza = new THREE.Group();
    const marco = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, 0.35), M.torre); cabeza.add(marco);
    const focos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.3, 0.45, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 0.3, roughness: 0.2 }), filas * cols);
    const m = new THREE.Matrix4(); let k = 0;
    for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) { m.makeTranslation(-ancho / 2 + ancho * (i + 0.5) / cols, -alto / 2 + alto * (j + 0.5) / filas, 0.35); focos.setMatrixAt(k++, m); }
    cabeza.add(focos); cabeza.traverse(o => (o.castShadow = true));
    return cabeza;
  }
  for (const t of TORRES) {
    const g = new THREE.Group();
    if (t.tipo === 'doble') {
      // torre doble de la esquina noreste: dos columnas, plataforma, pantalla abajo y luces arriba
      const H = 40;
      for (const x of [-3.4, 3.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, H, 12), M.torre); col.position.set(x, H / 2, 0); col.castShadow = true; g.add(col);
      }
      for (const [h, alto] of [[5.6, 0.4], [12, 0.4], [24, 0.35], [H - 4.6, 0.4]]) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(7.6, alto, 0.5), M.torre); v.position.y = h; v.castShadow = true; g.add(v);
      }
      const plataforma = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.2, 2.2), M.aceroOscuro); plataforma.position.set(0, 24, 0.6); g.add(plataforma);
      const pantalla = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.8, 0.6), M.pantalla); pantalla.position.set(0, 8.8, 0.7); pantalla.castShadow = true; g.add(pantalla);
      const cab = cabezaLuces(9, 5.2, 4, 7); cab.position.set(0, H - 1.4, 0.3); cab.rotation.x = -0.28; g.add(cab);
    } else {
      const fuste = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.6, ALTO_TORRE, 12), M.torre);
      fuste.position.y = ALTO_TORRE / 2; fuste.castShadow = true; g.add(fuste);
      const cab = cabezaLuces(5.4, 4.2, 4, 5); cab.position.set(0, ALTO_TORRE + 1.6, 0.4); cab.rotation.x = -0.32; g.add(cab);
    }
    const hacia = P(0, 0, 0).sub(P(t.x, t.y, 0)); g.rotation.y = Math.atan2(hacia.x, hacia.z);
    g.position.copy(P(t.x, t.y, 0)); escena.add(g);
  }

  // ---------- cerros orientales y ciudad alrededor
  {
    // dirección del oriente geográfico en coordenadas locales (la cancha está girada 19,3°)
    const giro = THREE.MathUtils.degToRad(19.3);
    const este = new THREE.Vector2(Math.cos(giro), Math.sin(giro)), norte = new THREE.Vector2(-Math.sin(giro), Math.cos(giro));
    const pos = [], idx = [], N = 220, perfiles = [0, 0.55, 1, 0.75, 0];
    const dist = [8200, 9800, 11200, 12600, 15500];
    const cresta = (t) => 760 + 260 * Math.sin(t * 7.1) + 140 * Math.sin(t * 17.3 + 1) + 70 * Math.sin(t * 41 + 2) + 35 * Math.sin(t * 97);
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = -26000 + 52000 * t;
      for (let j = 0; j < dist.length; j++) {
        const p = este.clone().multiplyScalar(dist[j] + 400 * Math.sin(t * 9)).add(norte.clone().multiplyScalar(a));
        const v = P(p.x, p.y, perfiles[j] * cresta(t * 6) * (j === 2 ? 1 : 0.92));
        pos.push(v.x, v.y, v.z);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < dist.length - 1; j++) {
      const k = i * dist.length + j; idx.push(k, k + dist.length, k + 1, k + 1, k + dist.length, k + dist.length + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    escena.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3e5240, roughness: 1, flatShading: true, side: THREE.DoubleSide })));

    // barrios de Kennedy: bloques bajos de ladrillo y algunas torres, fuera del cuadro satelital
    const casas = [], paso = 24;
    for (let x = -2600; x <= 2600; x += paso) for (let y = -2600; y <= 2600; y += paso) {
      if (Math.abs(x) < 262 && Math.abs(y) < 262) continue;
      if (((x / paso) | 0) % 6 === 0 || ((y / paso) | 0) % 7 === 0) continue; // avenidas
      if (azar() < 0.12) continue;
      casas.push([x + (azar() - 0.5) * 6, y + (azar() - 0.5) * 6]);
    }
    const caja1 = new THREE.BoxGeometry(1, 1, 1); caja1.translate(0, 0.5, 0);
    const malla = new THREE.InstancedMesh(caja1, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), casas.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(ARRIBA, (azar() - 0.5) * 0.1), sc = new THREE.Vector3(), col = new THREE.Color();
    const tonos = ['#8f5440', '#9c6149', '#a8705a', '#c9bda8', '#b9b2a6', '#7e4a3a', '#d4cfc4'];
    const GRIS = new THREE.Color('#8d8a86');
    casas.forEach(([x, y], i) => {
      const torre = azar() < 0.035, alto = torre ? 26 + azar() * 22 : 6 + azar() * 7;
      sc.set(14 + azar() * 6, alto, 14 + azar() * 6); m.compose(P(x, y, 0), q, sc); malla.setMatrixAt(i, m);
      col.set(tonos[(azar() * tonos.length) | 0]).lerp(GRIS, 0.4); malla.setColorAt(i, col);
    });
    malla.receiveShadow = true; escena.add(malla);
  }

  // ---------- fotos de Higgsfield proyectadas sobre el 3D
  malla.userData.sillas = true;
  // sinFoto: las fotos todavía muestran gradas en la esquina de la pantalla, que no tiene: ahí queda la maqueta
  // las fotos salen cálidas y lavadas (luz de tarde): se enfrían, se satura el verde y sube el contraste
  proy = crearProyeccion({ renderer, escena, P, noche, sinFoto: [37.4, 56.4, 1e5, 1e5], grado: { balance: [0.92, 1.0, 1.2], saturacion: 1.2, contraste: 1.15, brillo: 1.06, verde: 1 } });

  // ---------- espacios publicitarios
  // LED a lo largo del costado oriental (lo que ve la cámara de TV desde la Occidental), 10 vallas en la
  // malla de la tribuna Oriental, 8 vallas fijas de 6 × 1 m detrás de cada arco, tapetes a los lados de los arcos
  // y dummies en las dos esquinas del costado oriental (donde más se ponen), girados hacia la cámara de TV.
  const espacios = [], zonas = [], resaltes = crearResaltes();
  const led = crearEspacio({ id: 'led', centro: P(38.4, 0, 0.62), normal: new THREE.Vector3(-1, 0, 0), ancho: 90, alto: 1.1, numero: 'VALLA LED', medida: '90 m', tipo: 'led' });
  espacios.push(led);
  // LED detrás de cada arco, por detrás de las vallas fijas y un poco más alta, para que se vean las dos
  for (const [lado, y, nz] of [['norte', 59.6, 1], ['sur', -59.6, -1]]) {
    espacios.push(crearEspacio({ id: `led-${lado}`, centro: P(0, y, 1.75), normal: new THREE.Vector3(0, 0, nz), ancho: 60, alto: 1, numero: `LED ${lado.toUpperCase()}`, medida: '60 m', tipo: 'led' }));
  }
  const VALLA_OR = (k) => 41.4 - (k - 1) * 9.2; // 10 vallas en la malla de la Oriental, de norte a sur
  for (let k = 1; k <= 10; k++) {
    espacios.push(crearEspacio({ id: `valla-or-${k}`, centro: P(42.55, VALLA_OR(k), 2.2), normal: new THREE.Vector3(-1, 0, 0), ancho: 8.4, alto: 1.2, numero: `OR${k}`, medida: '8 × 1,2 m', tipo: 'valla' }));
  }
  const VALLA_X = (k) => -24.5 + (k - 1) * 7; // 8 vallas por fondo, de occidente a oriente
  for (const [lado, y, nz] of [['n', 57.3, 1], ['s', -57.3, -1]]) {
    for (let k = 1; k <= 8; k++) {
      espacios.push(crearEspacio({ id: `valla-${lado}-${k}`, centro: P(VALLA_X(k), y, 0.55), normal: new THREE.Vector3(0, 0, nz), ancho: 5.8, alto: 1, numero: `${lado.toUpperCase()}${k}`, medida: '6 × 1 m', tipo: 'valla' }));
    }
  }
  // un panel acostado en el gramado; "arriba" (lo que se lee) apunta en la dirección dada (local x, y)
  const acostado = (m, dx, dy) => {
    const L = Math.hypot(dx, dy); dx /= L; dy /= L;
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(dy, 0, dx), new THREE.Vector3(dx, 0, -dy), new THREE.Vector3(0, 1, 0)));
  };
  let nt = 0;
  for (const y of [55, -55]) for (const x of [-15, 15]) {
    // tapete a cada lado del arco: lado largo paralelo a la línea de gol, se lee desde el centro de la cancha
    const t = crearEspacio({ id: `tapete-${++nt}`, centro: P(x, y, 0.35), normal: new THREE.Vector3(0, 1, 0), ancho: 9, alto: 3, numero: `TAPETE ${nt}`, medida: '9 × 3 m', tipo: 'tapete' });
    acostado(t, 0, Math.sign(y)); espacios.push(t);
  }
  const TV = [-46, 0];
  for (const [k, y] of [[1, 56], [-1, -56]]) {
    const n = k > 0 ? 1 : 2, x = 31;
    const d = crearEspacio({ id: `dummy-${n}`, centro: P(x, y, 0.4), normal: new THREE.Vector3(0, 1, 0), ancho: 9, alto: 3, numero: `DUMMY ${n}`, medida: '9 × 3 m', tipo: 'dummy' });
    acostado(d, x - TV[0], y - TV[1]); espacios.push(d);
  }
  espacios.forEach((m) => escena.add(m));

  // zonas: tribunas (caja desde el frente hacia afuera), cancha y torre con pantalla
  const zona = (id, centro, tam, giro = 0) => { const z = crearZona({ id, centro, tam, giro }); zonas.push(z.caza); escena.add(z.caza, z.luz); };
  const FONDO = { norte: 16, oriental: 11, 'occidental-norte': 24, 'occidental-sur': 22 };
  const ALTO = { norte: 10, oriental: 8, 'occidental-norte': 17, 'occidental-sur': 17 };
  for (const s of SEGMENTOS) {
    const a = new THREE.Vector2(...s.A), b = new THREE.Vector2(...s.B), m = a.clone().add(b).multiplyScalar(0.5);
    let n = new THREE.Vector2(-(b.y - a.y), b.x - a.x).normalize(); if (n.dot(m) < 0) n.negate();
    const f = FONDO[s.id], c = m.clone().add(n.clone().multiplyScalar(f / 2 + 1));
    zona(s.id, P(c.x, c.y, ALTO[s.id] / 2), new THREE.Vector3(a.distanceTo(b), ALTO[s.id], f), Math.atan2(b.y - a.y, b.x - a.x));
  }
  zona('pantalla', P(48.6, 68.6, 9), new THREE.Vector3(11, 8, 4), Math.atan2(48.6, 68.6));

  // ---------- vistas: la dirección es la de las fotos proyectadas (así la foto cae en su sitio) y la distancia la
  // calcula el encuadre para que "puntos" llene la pantalla; "vertical" es la misma vista para un celular de pie
  const V = (pos, mira, fov = 40, mas = {}) => ({ pos: P(...pos), mira: P(...mira), fov, ...mas, ...(mas.vertical ? { vertical: { pos: P(...mas.vertical[0]), mira: P(...mas.vertical[1]) } } : {}) });
  const porId = Object.fromEntries(espacios.map((m) => [m.userData.id, m]));
  const pts = (...ids) => ids.flatMap((id) => esquinas(porId[id]));
  const caja3 = (x0, x1, y0, y1, h) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [P(x, y, 0), P(x, y, h)]));
  const serie = (pre, n) => Array.from({ length: n }, (_, k) => `${pre}${k + 1}`);
  const tribuna = (id) => { const g = SEGMENTOS.find((x) => x.id === id), f = FONDO[id], s = Math.sign; return g.A[0] === g.B[0] || Math.abs(g.A[0]) > 42 ? caja3(g.A[0], g.A[0] + s(g.A[0]) * f, g.A[1], g.B[1], ALTO[id]) : caja3(g.A[0], g.B[0], g.A[1], g.A[1] + s(g.A[1]) * f, ALTO[id]); };
  const vistas = {
    completo: V([-60, 2, 128], [18, 3, 0], 40, { puntos: [...caja3(-76, 0, -58, 62, 17), ...caja3(0, 52, -64, 74, 8)], aire: 0.97, vertical: [[-46, -150, 150], [0, 0, 0]] }),
    tv: V([-46, 0, 30], [40, 0, 1], 40, { puntos: [...pts('led'), P(8, 0, 0)], aire: 1.02, vertical: [[-34, -66, 26], [34, 0, 1]] }),
    norte: V([0, -2, 46], [0, 70, 4], 40, { puntos: tribuna('norte'), vertical: [[-38, 0, 30], [6, 68, 4]] }),
    oriental: V([-30, 2, 46], [46, 4, 4], 42, { puntos: tribuna('oriental'), vertical: [[-14, -62, 34], [46, 6, 4]] }),
    'occidental-norte': V([24, 22, 58], [-62, 42, 6], 40, { puntos: tribuna('occidental-norte') }),
    'occidental-sur': V([24, -40, 54], [-60, -42, 6], 40, { puntos: tribuna('occidental-sur') }),
    'zona-vip': V([6, 26, 21], [-60, 40, 8], 40, { puntos: caja3(-50, -66, 18, 62, 17), aire: 1.02 }),
    'fondo-norte': V([-14, 14, 15], [0, 57.3, 1], 44, { puntos: pts('valla-n-1', 'valla-n-8', 'led-norte'), vertical: [[-34, 34, 9], [2, 57, 1]] }),
    'fondo-sur': V([-14, -14, 15], [0, -57.3, 1], 44, { puntos: pts('valla-s-1', 'valla-s-8', 'led-sur'), vertical: [[-34, -34, 9], [2, -57, 1]] }),
    tapetes: V([-60, 0, 62], [0, 0, 0], 40, { puntos: pts(...serie('tapete-', 4)), vertical: [[-40, -90, 70], [0, 0, 0]] }),
    dummies: V([-46, 0, 40], [28, 0, 0], 44, { puntos: pts('dummy-1', 'dummy-2'), vertical: [[-34, -90, 46], [28, 0, 0]] }),
    pantalla: V([10, 30, 22], [48, 68, 10], 42, { puntos: caja3(43, 54, 63, 74, 22), aire: 1.35 }),
    'led-norte': V([-18, 20, 13], [0, 59.6, 1.7], 42, { puntos: pts('led-norte'), vertical: [[-36, 38, 10], [0, 59, 1.7]] }),
    'led-sur': V([-18, -20, 13], [0, -59.6, 1.7], 42, { puntos: pts('led-sur'), vertical: [[-36, -38, 10], [0, -59, 1.7]] }),
    'vallas-oriental': V([-8, 0, 13], [43, 0, 2.4], 44, { puntos: pts('valla-or-1', 'valla-or-10'), vertical: [[20, -62, 9], [43, 0, 2.4]] }),
  };
  vistas.led = vistas.tv; vistas.publicidad = vistas.completo;
  // cada espacio de cerca: el panel ocupa buena parte de la pantalla y se alcanza a ver lo que tiene al lado
  const solo = (id, pos, mira) => (vistas[id] = V(pos, mira, 34, { puntos: pts(id), aire: 2.1 }));
  for (let k = 1; k <= 8; k++) for (const [l, s] of [['n', 1], ['s', -1]]) solo(`valla-${l}-${k}`, [VALLA_X(k) - 5, s * 40, 5], [VALLA_X(k), s * 57.3, 0.6]);
  for (let k = 1; k <= 10; k++) solo(`valla-or-${k}`, [14, VALLA_OR(k) - 7, 8], [42.5, VALLA_OR(k), 2.2]);
  for (const [k, x, s] of [[1, -15, 1], [2, 15, 1], [3, -15, -1], [4, 15, -1]]) solo(`tapete-${k}`, [x - 10, s * 36, 12], [x, s * 55, 0.3]);
  solo('dummy-1', [-8, 24, 16], [31, 56, 0.4]); solo('dummy-2', [-8, -24, 16], [31, -56, 0.4]);
  const anclas = Object.fromEntries([...espacios, ...zonas].map((m) => [m.userData.id, m.position.clone().add(new THREE.Vector3(0, m.userData.tipo === 'zona' ? 8 : 2.6, 0))]));
  anclas.led = P(38.4, 0, 3); anclas['led-norte'] = P(-24, 59.6, 4); anclas['led-sur'] = P(-24, -59.6, 4);
  anclas['fondo-norte'] = P(8, 57.3, 3); anclas['fondo-sur'] = P(8, -57.3, 3); anclas['vallas-oriental'] = P(42.5, -24, 4.5);
  anclas.publicidad = P(0, 0, 1); anclas.led = P(38.4, 24, 2); anclas['vallas-oriental'] = P(42.5, -20, 3); anclas.dummies = P(31, -56, 1); anclas.tapetes = P(-15, -55, 1); anclas['fondo-sur'] = P(12, -57.3, 1.5);
  // dentro de las tribunas occidentales: arriba la zona VIP, abajo las tiendas de comida y por fuera los accesos
  Object.assign(anclas, { 'zona-vip': P(-60, 42, 14), 'comidas-norte': P(-52, 22, 3), 'comidas-sur': P(-49, -34, 3), accesos: P(-70, -55, 6) });

  proy.parchearEscena();
  proy.profundidades();

  // ---------- día de partido: 22 jugadores, público, torres encendidas y ciudad con luces
  const jug = crearJugadores(escena, { cuantos: 22, noche, escala: 1.3, uniforme: (i) => (i % 11 === 0 ? ['#d9a441', '#d9a441'] : i < 11 ? ['#101010', '#101010'] : ['#f4f2ec', '#f4f2ec']) });
  const jugar = partido({ jugadores: jug, balon: crearBalon(escena, 0.3), largo: CANCHA.largo - 4, ancho: CANCHA.ancho - 4, aMundo: (u, v) => [v, -u] });
  const publico = crearPublico(escena, innerWidth < 900 ? sillas.filter((_, i) => i % 2) : sillas, { noche, lleno: innerWidth < 900 ? 0.95 : 0.8 });
  const haces = TORRES.map((t) => crearHaz(escena, P(t.x, t.y, t.tipo === 'doble' ? 38.6 : ALTO_TORRE + 1.6), P(t.x * 0.15, t.y * 0.3, 0), noche));
  let ciudad;
  { const pos = [], n = 1800; for (let i = 0; i < n; i++) { const a = azar() * 6.283, r = 270 + azar() * azar() * 2300; pos.push(Math.cos(a) * r, 4 + azar() * 14, Math.sin(a) * r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ciudad = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffc98a, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); ciudad.userData = { sinFoto: true, sinProfundidad: true }; escena.add(ciudad); }
  let nocheMeta = 0; const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vida = [(t, dt) => {
    if (!quieto || !vida.listo) { jugar(t, dt); jug.listo(); vida.listo = true; }
    noche.value += (nocheMeta - noche.value) * (1 - Math.exp(-dt * 1.9)); if (Math.abs(nocheMeta - noche.value) < 0.002) noche.value = nocheMeta;
    publico.u.uT.value = quieto ? 0 : t; publico.u.uLlega.value += (nocheMeta - publico.u.uLlega.value) * (1 - Math.exp(-dt * 1.1)); publico.malla.visible = publico.u.uLlega.value > 0.01;
    ciudad.material.opacity = noche.value * 0.85; ciudad.visible = noche.value > 0.01; haces.forEach((f) => f());
  }];
  controles.minDistance = 6; controles.maxDistance = 420; controles.maxPolarAngle = Math.PI * 0.485;
  return armar({
    renderer, escena, camara, controles, lienzo, vistas, espacios, zonas, resaltes, anclas, vida, antesDeRender: (cam) => proy.actualizar(cam),
    limites: { x0: -75, x1: 55, y0: -80, y1: 80 }, extra: { partido(si) { nocheMeta = si ? 1 : 0; }, get esPartido() { return nocheMeta === 1; } },
  });
}
