// Piezas comunes de las dos maquetas (sede y estadio): vuelo de cámara, espacios publicitarios
// (paneles que se pueden señalar y escoger) y zonas que se iluminan al pasar el mouse.
import * as THREE from 'three';

export const P = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
export const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- vuelo de cámara, como un dron: la cámara gira alrededor de lo que mira (ángulo, altura y distancia
// por separado) en vez de ir en línea recta. A mitad de camino se aleja y sube un poco, para no atravesar techos.
const suavisimo = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function crearVuelo(camara, controles) {
  let v = null;
  const des = new THREE.Vector3(), e0 = new THREE.Spherical(), e1 = new THREE.Spherical(), es = new THREE.Spherical();
  function volar(pos, mira, fov = camara.fov, { inmediato = false, dur } = {}) {
    if (v) { const ok = v.ok; v = null; ok(false); }
    if (inmediato || reduce) {
      camara.position.copy(pos); controles.target.copy(mira); camara.fov = fov; camara.updateProjectionMatrix(); controles.update();
      controles.enabled = true; return Promise.resolve(true);
    }
    const m0 = controles.target.clone();
    e0.setFromVector3(des.subVectors(camara.position, m0)); e1.setFromVector3(des.subVectors(pos, mira));
    let giro = e1.theta - e0.theta; giro = Math.atan2(Math.sin(giro), Math.cos(giro)); // siempre por el lado corto
    const paseo = m0.distanceTo(mira), rm = Math.max(e0.radius, e1.radius);
    const d = paseo + Math.abs(e0.radius - e1.radius) + Math.abs(giro) * rm * 0.5;
    controles.enabled = false;
    return new Promise((ok) => {
      v = {
        t0: performance.now(), dur: dur ?? Math.min(3400, Math.max(1100, 900 + Math.sqrt(d) * 150)), m0, m1: mira.clone(), p1: pos.clone(),
        r0: Math.log(e0.radius), r1: Math.log(e1.radius), th: e0.theta, giro, ph0: e0.phi, ph1: e1.phi,
        lejos: Math.min(0.9, paseo / Math.max(30, rm) * 0.42), sube: Math.min(0.42, 0.06 + paseo / Math.max(60, rm) * 0.16 + Math.abs(giro) * 0.08), f0: camara.fov, f1: fov, ok,
      };
    });
  }
  function paso(t) {
    if (!v) return false;
    const k = Math.min(1, Math.max(0, (t - v.t0) / v.dur)), e = suavisimo(k), lomo = Math.sin(Math.PI * e);
    controles.target.lerpVectors(v.m0, v.m1, suavisimo(Math.min(1, k * 1.1)));
    es.set(Math.exp(v.r0 + (v.r1 - v.r0) * e) * (1 + v.lejos * lomo), Math.max(0.06, v.ph0 + (v.ph1 - v.ph0) * e - v.sube * lomo), v.th + v.giro * e);
    camara.position.copy(controles.target).add(des.setFromSpherical(es));
    if (camara.position.y < 2.5) camara.position.y = 2.5;
    camara.fov = v.f0 + (v.f1 - v.f0) * e; camara.updateProjectionMatrix();
    camara.lookAt(controles.target);
    if (k >= 1) { const ok = v.ok; camara.position.copy(v.p1); v = null; controles.enabled = true; controles.update(); ok(true); }
    return true;
  }
  // el usuario agarró la maqueta en pleno vuelo: se queda donde va y el control es suyo
  function soltar() { if (!v) return; const ok = v.ok; v = null; controles.enabled = true; controles.update(); ok(false); }
  return { volar, paso, soltar, get activo() { return !!v; } };
}

// ---------- encuadre: con la dirección de la vista fija, busca la distancia y el centro para que todos los puntos
// llenen la parte libre de la pantalla (descontando título, menú y ficha), en cualquier tamaño y proporción.
export function encajar({ pos, mira, puntos, aire = 1.06 }, fov, w, h, mg, minimo = 6) {
  const dir = pos.clone().sub(mira).normalize(), m = mira.clone();
  const der = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), arr = dir.clone().cross(der).normalize();
  const ty = Math.tan(fov * Math.PI / 360), tx = ty * w / h;
  // rectángulo libre en coordenadas de pantalla (-1 a 1)
  const x0 = -1 + 2 * mg.izq / w, x1 = 1 - 2 * mg.der / w, y0 = -1 + 2 * mg.abajo / h, y1 = 1 - 2 * mg.arriba / h;
  let r = pos.distanceTo(mira); const q = new THREE.Vector3();
  for (let i = 0; i < 40; i++) {
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, detras = false;
    for (const p of puntos) {
      q.subVectors(p, m); const z = r - q.dot(dir); if (z < 1) { detras = true; break; }
      const x = q.dot(der) / (z * tx), y = q.dot(arr) / (z * ty);
      a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y);
    }
    if (detras) { r *= 1.5; continue; }
    const k = Math.max((a1 - a0) / (x1 - x0), (b1 - b0) / (y1 - y0)) * aire;
    // correr el centro hasta que lo visto quede en la mitad del rectángulo libre
    m.addScaledVector(der, ((a0 + a1) / 2 - (x0 + x1) / 2) * r * tx * 0.8).addScaledVector(arr, ((b0 + b1) / 2 - (y0 + y1) / 2) * r * ty * 0.8);
    r = Math.max(minimo, r * (1 + (k - 1) * 0.8));
  }
  const p = m.clone().addScaledVector(dir, r);
  // el punto alrededor del que se gira vuelve a la altura original, sobre la misma línea de mirada
  const t = Math.abs(dir.y) > 0.12 ? (p.y - mira.y) / dir.y : 0;
  if (t > r * 0.4 && t < r * 2.2) m.copy(p).addScaledVector(dir, -t);
  return { pos: p, mira: m };
}

// ---------- paneles de espacios publicitarios
const DORADO = '#E9CEA9';
const FUENTE = (f, peso = 700) => `${peso} ${f}px ${peso === 700 ? 'Owners, ' : ''}"Hanken Grotesk", sans-serif`;
// espacio libre: negro con marco dorado y la invitación ("TU MARCA AQUÍ"); el número y la medida van chiquitos
export function texturaEspacio({ numero = '', medida = '', tipo = 'valla', ancho = 512, alto = 512, proporcion = 0, lona = false }) {
  if (lona) return lonaLibre({ numero, medida, ancho, alto });
  const largo = proporcion > 8; if (largo) ancho = Math.min(4096, ancho * 4);
  const kx = proporcion ? (ancho / proporcion) / alto : 1; // la textura puede ir aplastada: así las letras salen derechas
  const c = document.createElement('canvas'); c.width = ancho; c.height = alto;
  const g = c.getContext('2d'); g.save(); g.scale(kx, 1);
  const W = ancho / kx, H = alto;
  g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(233,206,169,.16)'; g.lineWidth = Math.max(1.5, H * 0.012);
  for (let x = -H, p = Math.max(18, H * 0.11); x < W + H; x += p) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
  const borde = Math.max(4, Math.min(W, H) * 0.045);
  g.strokeStyle = DORADO; g.lineWidth = borde; g.strokeRect(borde / 2, borde / 2, W - borde, H - borde);
  g.fillStyle = DORADO; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (H >= W * 0.5) {
    g.font = FUENTE(H * 0.25); g.font = FUENTE(H * 0.25 * Math.min(1, W * 0.8 / g.measureText('TU MARCA').width)); g.fillText('TU MARCA', W / 2, H * 0.36); g.fillText('AQUÍ', W / 2, H * 0.58);
    g.font = FUENTE(H * 0.07, 600); g.fillStyle = 'rgba(233,206,169,.8)'; g.fillText(`${numero} · ${medida}`, W / 2, H * 0.8);
  } else {
    const n = Math.max(1, Math.round(W / (H * 9)));
    for (let i = 0; i < n; i++) {
      const x = W / n * (i + 0.5), cabe = Math.min(1, (W / n) / (H * 5.4));
      g.font = FUENTE(H * 0.56 * cabe); g.fillStyle = DORADO; g.fillText('TU MARCA AQUÍ', x, H * (cabe < 0.8 ? 0.42 : 0.54));
      if (cabe < 0.8) { g.font = FUENTE(H * 0.13, 600); g.fillStyle = 'rgba(233,206,169,.8)'; g.fillText(`${numero} · ${medida}`, x, H * 0.76); }
    }
  }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ---------- lonas de la sede: siempre fondo blanco y logo en negro, como las de las mallas de verdad
const BLANCO = '#ffffff', TINTA = '#232323';
function lonaLibre({ numero, medida, ancho: W, alto: H }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = BLANCO; g.fillRect(0, 0, W, H);
  const b = H * 0.03, m = H * 0.07; g.strokeStyle = '#c79f63'; g.lineWidth = b; g.setLineDash([H * 0.12, H * 0.07]); g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TINTA; g.font = FUENTE(H * 0.42); g.font = FUENTE(H * 0.42 * Math.min(1, W * 0.8 / g.measureText('TU MARCA AQUÍ').width)); g.fillText('TU MARCA AQUÍ', W / 2, H * 0.44);
  g.fillStyle = '#7a6a50'; g.font = FUENTE(H * 0.12, 600); g.fillText(`${numero} · ${medida}`, W / 2, H * 0.76);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// un logo a color pasa a una sola tinta: se quita el fondo (el color de las esquinas) y lo casi blanco de adentro
function enTinta(logo) {
  const k = Math.min(1, 900 / Math.max(logo.width, logo.height)), w = Math.max(1, Math.round(logo.width * k)), h = Math.max(1, Math.round(logo.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(logo, 0, 0, w, h);
  let im; try { im = g.getImageData(0, 0, w, h); } catch { return logo; }
  const d = im.data, luz = (i) => (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11), esq = [0, (w - 1) * 4, (h - 1) * w * 4, (h * w - 1) * 4], opaco = esq.every((i) => d[i + 3] > 240), f = [d[0], d[1], d[2]];
  let claros = 0, vistos = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { vistos++; if (luz(i) > 215) claros++; }
  const calar = !opaco && claros < vistos * 0.85; // un logo todo blanco se pinta entero; si no, lo blanco queda blanco
  for (let i = 0; i < d.length; i += 4) {
    let a = d[i + 3];
    if (opaco) a = Math.min(255, Math.max(0, Math.hypot(d[i] - f[0], d[i + 1] - f[1], d[i + 2] - f[2]) - 24) * 2.6);
    else if (calar) a *= Math.min(1, Math.max(0, (240 - luz(i)) / 45));
    d[i] = d[i + 1] = d[i + 2] = 35; d[i + 3] = a;
  }
  g.putImageData(im, 0, 0); return c;
}

// panel con marca: fondo de color + logo (contenido) o el nombre en grande
export function texturaMarca({ marca = '', fondo = '#ffffff', texto = '#111111', logo = null, lleno = false, proporcion = 0, ancho = 1024, alto = 512, lona = false }) {
  if (lona) { fondo = BLANCO; texto = TINTA; if (logo && !lleno) logo = enTinta(logo); }
  // las vallas muy largas (LED, oriental) se dibujan más anchas para que el arte repetido no salga borroso
  if (proporcion > 8) ancho = Math.min(4096, ancho * 4);
  const c = document.createElement('canvas'); c.width = ancho; c.height = alto;
  const g = c.getContext('2d');
  g.fillStyle = fondo; g.fillRect(0, 0, ancho, alto);
  const mx = ancho * 0.08, my = alto * 0.14, w = ancho - mx * 2, h = alto - my * 2;
  if (logo && lleno) {
    // arte de valla completa: ocupa todo el alto y se repite a lo largo si el espacio es más largo que el arte
    // ancho del arte en píxeles según las medidas reales del espacio (la textura no siempre tiene sus proporciones)
    const lw = ancho * (logo.width / logo.height) / (proporcion || ancho / alto);
    if (lw >= ancho * 0.9) g.drawImage(logo, 0, 0, ancho, alto);
    else { const n = Math.max(1, Math.round(ancho / lw)), paso = ancho / n; for (let i = 0; i < n; i++) g.drawImage(logo, i * paso, 0, paso, alto); }
  } else if (proporcion >= 4 && (logo || marca)) {
    // espacios muy largos (LED): logo y nombre se repiten a lo largo, separados, con las medidas reales
    const px = ancho / proporcion, alLogo = 0.62; // px = ancho en la textura de un tramo tan ancho como alto
    g.font = `700 ${alto * 0.62}px Owners, "Hanken Grotesk", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const nombre = marca.toUpperCase(), kx = px / alto; // la textura está aplastada a lo ancho
    const aLogo = logo ? alto * alLogo * (logo.width / logo.height) : 0, aTexto = nombre ? g.measureText(nombre).width : 0;
    const pieza = aLogo + (logo && nombre ? alto * 0.35 : 0) + aTexto, uno = (pieza + alto * 2.2) * kx;
    const n = Math.max(1, Math.round(ancho / uno)), paso = ancho / n, cabe = Math.min(1, (paso * 0.88) / (pieza * kx));
    for (let i = 0; i < n; i++) {
      g.save(); g.translate(i * paso + paso / 2, alto / 2); g.scale(kx * cabe, cabe); g.translate(-pieza / 2, -alto / 2);
      if (logo) g.drawImage(logo, 0, alto * (1 - alLogo) / 2, aLogo, alto * alLogo);
      if (nombre) { g.fillStyle = texto; g.fillText(nombre, aLogo + (logo ? alto * 0.35 : 0), alto * 0.54); }
      g.restore();
    }
  } else if (logo) {
    const k = Math.min(w / logo.width, h / logo.height), lw = logo.width * k, lh = logo.height * k;
    g.drawImage(logo, (ancho - lw) / 2, (alto - lh) / 2, lw, lh);
  } else if (marca) {
    g.fillStyle = texto; g.textAlign = 'center'; g.textBaseline = 'middle';
    let f = h * 0.8; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`;
    const tw = g.measureText(marca.toUpperCase()).width; if (tw > w) { f *= w / tw; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`; }
    g.fillText(marca.toUpperCase(), ancho / 2, alto / 2 + f * 0.04);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}
export const cargarImagen = (src) => new Promise((ok) => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

// Un espacio es un panel plano: centro, normal hacia donde mira (vector three) y tamaño en metros. Los que van de
// pie llevan atrás su caja (se ven como una valla de verdad, no como una calcomanía flotando) y todos, un marco
// dorado que aparece al señalarlos o escogerlos.
const matCaja = new THREE.MeshBasicMaterial({ color: 0x15130f, toneMapped: false });
export function crearEspacio({ id, centro, normal, ancho, alto, numero, medida, tipo, inclinado = 0, lona = false }) {
  const proporcion = ancho / alto;
  const tam = { ancho: proporcion >= 1 ? 1024 : Math.round(1024 * proporcion), alto: proporcion >= 1 ? Math.max(128, Math.round(1024 / proporcion)) : 1024 };
  if (lona) { tam.ancho = innerWidth < 900 ? 512 : 768; tam.alto = Math.round(tam.ancho / proporcion); } // son muchas: textura más liviana
  const rotulo = { numero, medida, tipo, proporcion, lona, ...tam };
  const mat = new THREE.MeshBasicMaterial({ map: texturaEspacio(rotulo), transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat);
  m.position.copy(centro);
  m.lookAt(centro.clone().add(normal));
  if (inclinado) m.rotateX(-inclinado);
  m.renderOrder = 5;
  const nada = { sinProfundidad: true, sinFoto: true };
  if (!lona && (tipo === 'valla' || tipo === 'led')) {
    const caja = new THREE.Mesh(new THREE.BoxGeometry(ancho + 0.14, alto + 0.14, 0.12), matCaja);
    caja.position.z = -0.075; caja.userData = nada; m.add(caja);
  }
  const b = Math.max(0.09, Math.min(0.32, Math.min(ancho, alto) * 0.07)), X = ancho / 2 + 0.1, Y = alto / 2 + 0.1;
  const forma = new THREE.Shape([[-X - b, -Y - b], [X + b, -Y - b], [X + b, Y + b], [-X - b, Y + b]].map(([x, y]) => new THREE.Vector2(x, y)));
  forma.holes.push(new THREE.Path([[-X, -Y], [-X, Y], [X, Y], [X, -Y]].map(([x, y]) => new THREE.Vector2(x, y))));
  const marco = new THREE.Mesh(new THREE.ShapeGeometry(forma), new THREE.MeshBasicMaterial({ color: 0xf3c98a, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
  marco.position.z = 0.04; marco.renderOrder = 7; marco.visible = false; marco.userData = nada; m.add(marco);
  m.userData = { id, tipo, ...nada, rotulo, proporcion, marco, ancho, alto };
  return m;
}
// las 4 esquinas de un panel en el mundo (para encuadrarlo)
export function esquinas(m) {
  m.updateMatrixWorld();
  const { ancho, alto } = m.userData;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * ancho / 2, y * alto / 2, 0).applyMatrix4(m.matrixWorld));
}

// ---------- zonas: caja invisible para señalar + caja dorada translúcida que se enciende
export function crearZona({ id, centro, tam, giro = 0 }) {
  const geo = new THREE.BoxGeometry(tam.x, tam.y, tam.z);
  const caza = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  caza.position.copy(centro); caza.rotation.y = giro; caza.userData = { id, tipo: 'zona', sinProfundidad: true, sinFoto: true };
  const luz = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xf3c98a, transparent: true, opacity: 0, toneMapped: false }));
  luz.userData = { sinProfundidad: true, sinFoto: true, bordes }; bordes.userData = { sinProfundidad: true };
  luz.add(bordes); luz.position.copy(centro); luz.rotation.y = giro; luz.renderOrder = 4; luz.visible = false;
  caza.userData.luz = luz;
  return { caza, luz };
}

// ---------- opacidades que se mueven suave hacia su valor
export function crearResaltes() {
  const objetivos = new Map(); // mesh → opacidad objetivo
  function fijar(mesh, valor) { objetivos.set(mesh, valor); if (valor > 0) mesh.visible = true; }
  function paso(dt) {
    const k = 1 - Math.exp(-dt * 11);
    for (const [m, o] of objetivos) {
      const mat = m.material, b = mat.opacity + (o - mat.opacity) * k;
      if (Math.abs(o - b) < 0.004) { mat.opacity = o; objetivos.delete(m); if (!o) m.visible = false; } else mat.opacity = b;
      if (m.userData.bordes) m.userData.bordes.material.opacity = Math.min(1, mat.opacity * 4);
    }
  }
  return { fijar, paso };
}

// ---------- lo que comparten las dos escenas: bucle, encuadre, señalar, encender, girar solo, acercar y vestir
// vistas: { pos, mira, fov, puntos? (lo que debe caber), aire?, vertical?: { pos, mira } (pantallas de pie) }
// limites: { x0, x1, y0, y1, techo } hasta dónde se puede pasear; vida: funciones que se llaman en cada cuadro
export function armar({ renderer, escena, camara, controles, lienzo, vistas, espacios, zonas, resaltes, anclas, antesDeRender, limites, vida = [], extra = {} }) {
  const vuelo = crearVuelo(camara, controles);
  const rayo = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const margenes = { arriba: 0, der: 0, abajo: 0, izq: 0 };
  let sombras = 3, activo = false, encendido = null, escogido = null, marcados = null, cuadro = null, tAntes = 0;
  let girando = false, quieto = 0, reposo = false, zoomMeta = 0, alTocar = null;
  const corrido = new THREE.Vector2(), corridoMeta = new THREE.Vector2();
  const porId = new Map([...espacios, ...zonas].map((m) => [m.userData.id, m])), giros = new Map();
  Object.assign(controles, { enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.55, zoomSpeed: 0.8, zoomToCursor: true, enablePan: true, screenSpacePanning: false, panSpeed: 0.8 });

  let calidad = Math.min(devicePixelRatio, 1.75), lentos = 0, medidos = 0;
  function ajustar() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(calidad); renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
  }
  new ResizeObserver(ajustar).observe(lienzo); ajustar();
  // en equipos lentos se baja la resolución (y no los cuadros por segundo)
  function vigilar(dt) {
    if (globalThis.CALIDAD_FIJA || document.hidden || dt > 0.4) return;
    medidos++; if (dt > 1 / 32) lentos++;
    if (medidos < 90) return;
    if (lentos > 55 && calidad > 0.8) { calidad = Math.max(0.8, calidad * 0.78); ajustar(); }
    medidos = lentos = 0;
  }

  const tocar = () => { quieto = 0; reposo = false; if (vuelo.activo) vuelo.soltar(); alTocar?.(); };
  lienzo.addEventListener('pointerdown', tocar); lienzo.addEventListener('wheel', tocar, { passive: true });

  function pintarEspacios() {
    for (const m of espacios) {
      const id = m.userData.id, dentro = !marcados || marcados.has(id) || marcados.has(m.userData.tipo);
      // los que ya tienen marca se ven siempre completos; los libres de otra parte se apagan un poco, sin desaparecer
      resaltes.fijar(m, id === encendido || id === escogido || dentro || m.userData.marca ? 1 : 0.55);
      resaltes.fijar(m.userData.marco, id === escogido ? 1 : id === encendido ? 0.9 : 0);
    }
    for (const z of zonas) resaltes.fijar(z.userData.luz, z.userData.id === encendido ? 0.2 : 0);
  }
  // cambiar de arte: el panel gira como una puerta y al volver ya trae la marca
  function pasoGiros(t) {
    for (const [m, g] of giros) {
      const k = (t - g.t0) / 520; if (k < 0) continue;
      if (k >= 0.5 && g.tex) { m.material.map.dispose(); m.material.map = g.tex; g.tex = null; }
      m.scale.x = Math.max(0.001, k >= 1 ? 1 : Math.abs(Math.cos(Math.PI * suave(Math.min(1, k)))));
      if (k >= 1) giros.delete(m);
    }
  }
  const lim = limites && { a: P(limites.x0, limites.y1, 0), b: P(limites.x1, limites.y0, limites.techo ?? 20) };
  const antes = new THREE.Vector3();
  function noSalirse() {
    if (!lim) return;
    antes.copy(controles.target); controles.target.clamp(lim.a, lim.b);
    camara.position.add(controles.target).sub(antes); // la cámara se corre lo mismo: se siente como un tope, no como un salto
  }
  renderer.setAnimationLoop((t) => {
    if (!activo) return;
    const dt = Math.min(0.1, (t - tAntes) / 1000 || 0); vigilar((t - tAntes) / 1000); tAntes = t;
    // con la ficha abierta la imagen se corre, para que lo escogido quede en la parte libre
    if (corrido.distanceToSquared(corridoMeta) > 1e-7 || corrido.lengthSq()) {
      corrido.lerp(corridoMeta, reduce ? 1 : 1 - Math.exp(-dt * 7));
      if (!corridoMeta.lengthSq() && corrido.lengthSq() < 1e-6) { corrido.set(0, 0); camara.clearViewOffset(); }
      else { const w = lienzo.clientWidth, h = lienzo.clientHeight; camara.setViewOffset(w, h, corrido.x * w, corrido.y * h, w, h); }
    }
    if (!vuelo.paso(t)) {
      quieto += dt;
      if (zoomMeta) { // botones + y −
        const paso = zoomMeta * (1 - Math.exp(-dt * 8)); zoomMeta -= paso; if (Math.abs(zoomMeta) < 0.004) zoomMeta = 0;
        const v = camara.position.clone().sub(controles.target), r = v.length();
        camara.position.copy(controles.target).addScaledVector(v, Math.max(controles.minDistance, Math.min(controles.maxDistance, r * Math.exp(-paso))) / r);
      }
      // da la vuelta solo con el botón, o despacio en la vista general después de un rato sin tocar nada
      controles.autoRotate = girando || (reposo && quieto > 5 && !reduce);
      controles.autoRotateSpeed = girando ? 1.1 : 0.28 * Math.min(1, (quieto - 5) / 3);
      controles.update(dt); noSalirse();
    }
    // el plano cercano se corre con la distancia: de lejos el pasto y las canchas dejan de pelearse por la misma altura
    const cerca = Math.max(0.5, Math.min(14, camara.position.distanceTo(controles.target) * 0.035)); if (Math.abs(cerca - camara.near) > 0.05) { camara.near = cerca; camara.updateProjectionMatrix(); }
    resaltes.paso(dt); pasoGiros(t);
    const late = 0.86 + 0.14 * Math.sin(t / 520);
    for (const m of espacios) {
      const u = m.userData;
      if (!u.marca && !reduce) m.material.color.setScalar(late); else m.material.color.setScalar(1); // los libres laten
      if (u.tipo === 'led' && !reduce) m.material.map.offset.x = (t / 1000 * 1.6 / u.ancho) % 1;        // la LED corre
    }
    for (const f of vida) f(t / 1000, dt, camara);
    antesDeRender?.(camara);
    if (sombras > 0) { renderer.shadowMap.needsUpdate = true; sombras--; } // la escena no se mueve: sombra solo al arrancar
    renderer.render(escena, camara);
    cuadro?.(camara);
  });

  function encuadre(id, cerca = 0) {
    const v = vistas[id], w = lienzo.clientWidth || 1, h = lienzo.clientHeight || 1, dePie = w / h < 0.85;
    const base = dePie && v.vertical ? { ...v, ...v.vertical } : v;
    let r = base.puntos ? encajar(base, base.fov, w, h, margenes) : { pos: base.pos.clone(), mira: base.mira.clone() };
    if (cerca) r = { pos: r.pos.clone().lerp(r.mira, cerca), mira: r.mira };
    return { ...r, fov: base.fov };
  }
  // plano para el minimapa: cada zona vista desde arriba (x hacia el oriente, y de pantalla hacia el sur)
  const plano = zonas.map((z) => ({ id: z.userData.id, x: z.position.x, y: z.position.z, w: z.geometry.parameters.width, h: z.geometry.parameters.depth, giro: -THREE.MathUtils.radToDeg(z.rotation.y) }));
  return {
    plano, vistas, anclas, camara, controles, lienzo, espacios, escena, renderer, ...extra,
    get volando() { return vuelo.activo; },
    // devuelve true si llegó y false si el usuario (u otro vuelo) lo interrumpió
    ir(id, op = {}) {
      if (!vistas[id]) return Promise.resolve(true);
      const e = encuadre(id, op.cerca); quieto = 0; reposo = !!op.reposo; zoomMeta = 0;
      if (op.desde) { // entrada a la sección: arranca lejos y girada, y baja hasta la vista
        const d = e.pos.clone().sub(e.mira); d.applyAxisAngle(new THREE.Vector3(0, 1, 0), op.desde.giro); d.y *= 1.25;
        vuelo.volar(e.mira.clone().addScaledVector(d, op.desde.lejos), e.mira, e.fov, { inmediato: true });
      }
      return vuelo.volar(e.pos, e.mira, e.fov, op);
    },
    margenes(m) { Object.assign(margenes, m); },
    activar(si) { activo = si; quieto = 0; tAntes = performance.now(); if (si) ajustar(); },
    correr(x, y = 0) { corridoMeta.set(x, y); },
    alCuadro(f) { cuadro = f; }, alTocar(f) { alTocar = f; },
    girar(si) { girando = si; }, get girando() { return girando; },
    acercar(k) { quieto = 0; zoomMeta += k; },
    // doble clic: se va volando hacia ese punto
    acercarA(x, y) {
      const r = lienzo.getBoundingClientRect(); ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); rayo.setFromCamera(ptr, camara);
      const c = rayo.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.5), new THREE.Vector3()); if (!c) return;
      if (lim) c.clamp(lim.a, lim.b);
      const v = camara.position.clone().sub(controles.target).multiplyScalar(0.5);
      vuelo.volar(c.clone().add(v), c, camara.fov, { dur: 1100 });
    },
    señalar(x, y) {
      const r = lienzo.getBoundingClientRect();
      ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ptr, camara);
      const hit = rayo.intersectObjects(zonas, false)[0], esp = rayo.intersectObjects(espacios, false)[0];
      // los espacios ganan aunque una zona quede delante por poco
      return (esp && (!hit || esp.distance - hit.distance < 25) ? esp : hit)?.object.userData.id ?? null;
    },
    encender(id) { if (id === encendido) return; encendido = id; pintarEspacios(); },
    escoger(id) { escogido = id; pintarEspacios(); },
    marcar(conjunto) { marcados = conjunto; pintarEspacios(); },
    existe: (id) => porId.has(id),
    foto() { renderer.render(escena, camara); return lienzo; },
    // pinta la marca en el panel (o lo deja otra vez libre con null); con op.gira, dando la vuelta después de op.espera ms
    async pintar(id, pat, op = {}) {
      const m = porId.get(id); if (!m?.userData.rotulo) return;
      const r = m.userData.rotulo, pedido = (m.userData.pedido = (m.userData.pedido || 0) + 1);
      const logo = pat ? await cargarImagen(pat.logo) : null;
      if (pedido !== m.userData.pedido) return; // llegó otro cambio mientras cargaba el logo
      const tex = pat ? texturaMarca({ ...pat, logo, proporcion: r.proporcion, ancho: r.ancho, alto: r.alto, lona: r.lona }) : texturaEspacio(r);
      m.userData.marca = pat ? pat.marca || 'Asignado' : null;
      giros.get(m)?.tex?.dispose(); giros.delete(m); m.scale.x = 1;
      if (op.gira && !reduce && activo) giros.set(m, { t0: performance.now() + (op.espera || 0), tex });
      else { m.material.map.dispose(); m.material.map = tex; }
      pintarEspacios();
    },
  };
}
