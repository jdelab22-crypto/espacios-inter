// Piezas comunes de las dos maquetas (sede y estadio): vuelo de cámara, espacios publicitarios
// (paneles que se pueden señalar y escoger) y zonas que se iluminan al pasar el mouse.
import * as THREE from 'three';

export const P = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
export const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- vuelo de cámara: curva con un punto de control levantado y alejado, así la cámara
// sube, se abre y vuelve a bajar (nunca atraviesa techos) y la mirada se desliza sin saltos.
export function crearVuelo(camara, controles) {
  let v = null;
  function volar(pos, mira, fov = camara.fov, { inmediato = false, dur } = {}) {
    if (inmediato || reduce) {
      camara.position.copy(pos); controles.target.copy(mira); camara.fov = fov; camara.updateProjectionMatrix(); controles.update();
      v = null; return Promise.resolve();
    }
    const p0 = camara.position.clone(), m0 = controles.target.clone();
    const d = p0.distanceTo(pos) + m0.distanceTo(mira) * 0.5;
    const medio = p0.clone().lerp(pos, 0.5);
    const alto = Math.min(90, d * 0.22);
    const atras = medio.clone().sub(m0.clone().lerp(mira, 0.5)).setY(0).normalize().multiplyScalar(Math.min(60, d * 0.12));
    const c = medio.add(atras); c.y = Math.max(p0.y, pos.y) + alto;
    controles.enabled = false;
    return new Promise((ok) => {
      v = { t0: performance.now(), dur: dur ?? Math.min(3600, Math.max(1900, 1400 + d * 4.5)), p0, p1: pos.clone(), c, m0, m1: mira.clone(), f0: camara.fov, f1: fov, ok };
    });
  }
  function paso(t) {
    if (!v) return false;
    const k = Math.min(1, (t - v.t0) / v.dur), e = suave(k), u = 1 - e;
    // Bézier cuadrática para la posición; la mirada va un poco por delante para que el giro se sienta natural
    camara.position.set(
      u * u * v.p0.x + 2 * u * e * v.c.x + e * e * v.p1.x,
      u * u * v.p0.y + 2 * u * e * v.c.y + e * e * v.p1.y,
      u * u * v.p0.z + 2 * u * e * v.c.z + e * e * v.p1.z,
    );
    const em = suave(Math.min(1, k * 1.12));
    controles.target.lerpVectors(v.m0, v.m1, em);
    camara.fov = v.f0 + (v.f1 - v.f0) * e; camara.updateProjectionMatrix();
    camara.lookAt(controles.target);
    if (k >= 1) { const ok = v.ok; v = null; controles.enabled = true; controles.update(); ok(); }
    return true;
  }
  return { volar, paso, get activo() { return !!v; } };
}

// ---------- paneles de espacios publicitarios
const DORADO = '#E9CEA9';
export function texturaEspacio({ numero = '', medida = '', tipo = 'valla', ancho = 512, alto = 512 }) {
  const c = document.createElement('canvas'); c.width = ancho; c.height = alto;
  const g = c.getContext('2d');
  g.fillStyle = tipo === 'led' ? 'rgba(10,10,10,.92)' : 'rgba(12,12,12,.78)'; g.fillRect(0, 0, ancho, alto);
  g.save(); g.beginPath(); g.rect(0, 0, ancho, alto); g.clip();
  g.strokeStyle = 'rgba(233,206,169,.20)'; g.lineWidth = Math.max(2, alto * 0.012);
  const paso = Math.max(18, alto * 0.09);
  for (let x = -alto; x < ancho + alto; x += paso) { g.beginPath(); g.moveTo(x, alto); g.lineTo(x + alto, 0); g.stroke(); }
  g.restore();
  const borde = Math.max(4, Math.min(ancho, alto) * 0.035);
  g.strokeStyle = DORADO; g.lineWidth = borde; g.strokeRect(borde / 2, borde / 2, ancho - borde, alto - borde);
  g.fillStyle = DORADO; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (alto >= ancho * 0.5) {
    g.font = `700 ${alto * 0.34}px Owners, "Hanken Grotesk", sans-serif`; g.fillText(numero, ancho / 2, alto * 0.42);
    g.font = `600 ${alto * 0.085}px "Hanken Grotesk", sans-serif`; g.fillText(medida, ancho / 2, alto * 0.72);
    g.font = `600 ${alto * 0.06}px "Hanken Grotesk", sans-serif`; g.fillStyle = 'rgba(233,206,169,.75)'; g.fillText('DISPONIBLE', ancho / 2, alto * 0.84);
  } else {
    const texto = `${numero}${medida ? ' · ' + medida : ''}`;
    let f = alto * 0.5; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`;
    const w = g.measureText(texto).width; if (w > ancho * 0.86) { f *= ancho * 0.86 / w; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`; }
    g.fillText(texto, ancho / 2, alto * 0.54);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// panel con marca: fondo de color + logo (contenido) o el nombre en grande
export function texturaMarca({ marca = '', fondo = '#ffffff', texto = '#111111', logo = null, lleno = false, proporcion = 0, ancho = 1024, alto = 512 }) {
  // las vallas muy largas (LED, oriental) se dibujan más anchas para que el arte repetido no salga borroso
  if (lleno && logo && proporcion > 8) ancho = Math.min(4096, ancho * 4);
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
  } else if (logo) {
    const k = Math.min(w / logo.width, h / logo.height), lw = logo.width * k, lh = logo.height * k;
    g.drawImage(logo, (ancho - lw) / 2, (alto - lh) / 2, lw, lh);
  } else if (marca) {
    g.fillStyle = texto; g.textAlign = 'center'; g.textBaseline = 'middle';
    let f = h * 0.8; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`;
    const tw = g.measureText(marca.toUpperCase()).width; if (tw > w) { f *= w / tw; g.font = `700 ${f}px Owners, "Hanken Grotesk", sans-serif`; }
    g.fillText(marca.toUpperCase(), ancho / 2, alto / 2 + f * 0.04);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export const cargarImagen = (src) => new Promise((ok) => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

// Un espacio es un panel plano: centro, normal hacia donde mira (vector three) y tamaño en metros.
export function crearEspacio({ id, centro, normal, ancho, alto, numero, medida, tipo, inclinado = 0 }) {
  const proporcion = ancho / alto;
  const tam = { ancho: proporcion >= 1 ? 1024 : Math.round(1024 * proporcion), alto: proporcion >= 1 ? Math.max(96, Math.round(1024 / proporcion)) : 1024 };
  const tex = texturaEspacio({ numero, medida, tipo, ...tam });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat);
  m.position.copy(centro);
  m.lookAt(centro.clone().add(normal));
  if (inclinado) m.rotateX(-inclinado);
  m.renderOrder = 5;
  m.userData = { id, tipo, base: 0.9, sinProfundidad: true, sinFoto: true, rotulo: { numero, medida, tipo, ...tam }, proporcion };
  mat.opacity = 0.9;
  return m;
}

// ---------- zonas: caja invisible para señalar + caja dorada translúcida que se enciende
export function crearZona({ id, centro, tam, giro = 0 }) {
  const geo = new THREE.BoxGeometry(tam.x, tam.y, tam.z);
  const caza = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  caza.position.copy(centro); caza.rotation.y = giro; caza.userData = { id, tipo: 'zona', sinProfundidad: true, sinFoto: true };
  const luz = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe9cea9, transparent: true, opacity: 0, toneMapped: false }));
  luz.userData = { sinProfundidad: true, sinFoto: true }; bordes.userData = { sinProfundidad: true };
  luz.add(bordes); luz.position.copy(centro); luz.rotation.y = giro; luz.renderOrder = 4;
  caza.userData.luz = luz;
  return { caza, luz };
}

// ---------- estado visual de espacios y zonas (se anima suave en cada cuadro)
export function crearResaltes() {
  const objetivos = new Map(); // mesh → opacidad objetivo
  function fijar(mesh, valor) { objetivos.set(mesh, valor); }
  function paso() {
    let cambio = false;
    for (const [m, o] of objetivos) {
      const mat = m.material, a = mat.opacity, b = a + (o - a) * 0.18;
      if (Math.abs(o - b) < 0.004) { mat.opacity = o; objetivos.delete(m); } else mat.opacity = b;
      if (m.children[0]?.material) m.children[0].material.opacity = Math.min(1, mat.opacity * 4);
      cambio = true;
    }
    return cambio;
  }
  return { fijar, paso };
}

// proyecta un punto del mundo a coordenadas del lienzo (px) y dice si queda delante de la cámara
const tmp = new THREE.Vector3();
export function aPantalla(punto, camara, w, h) {
  tmp.copy(punto).project(camara);
  return { x: (tmp.x + 1) / 2 * w, y: (1 - tmp.y) / 2 * h, delante: tmp.z < 1 && tmp.z > -1 };
}

// lo que comparten las dos escenas: bucle, tamaño, señalar con el mouse, encender y filtrar
export function armar({ renderer, escena, camara, controles, lienzo, vistas, espacios, zonas, resaltes, anclas, antesDeRender }) {
  const vuelo = crearVuelo(camara, controles);
  const rayo = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let sombras = 3, activo = false, encendido = null, marcados = null, cuadro = null, corrido = 0, corridoMeta = 0;
  const porId = new Map([...espacios, ...zonas].map((m) => [m.userData.id, m]));
  // las vistas se pensaron para pantallas anchas: en una pantalla más angosta (celular de pie) se abre el ángulo
  // para que quepa lo mismo a lo ancho (p. ej. las 10 vallas de la Oriental), en vez de recortar los lados
  const ANCHO_REF = 1.5;
  const fovPara = (f) => {
    const a = camara.aspect || ANCHO_REF; if (a >= ANCHO_REF) return f;
    const r = Math.PI / 180; return Math.min(82, 2 * Math.atan(Math.tan((f * r) / 2) * ANCHO_REF / a) / r);
  };
  function ajustar() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
  }
  const tam = new THREE.Vector2();
  new ResizeObserver(ajustar).observe(lienzo); ajustar(); renderer.getSize(tam);
  function pintarEspacios() {
    for (const m of espacios) {
      const id = m.userData.id, visible = !marcados || marcados.has(id) || marcados.has(m.userData.tipo);
      resaltes.fijar(m, id === encendido ? 1 : visible ? (m.userData.marca ? 1 : 0.88) : 0.12);
      m.scale.setScalar(id === encendido ? 1.04 : 1);
    }
    for (const z of zonas) { const l = z.userData.luz; resaltes.fijar(l, z.userData.id === encendido ? 0.22 : 0); }
  }
  renderer.setAnimationLoop((t) => {
    if (!activo) return;
    // con la ficha abierta, la imagen se corre a la izquierda para que lo escogido quede a la vista
    if (Math.abs(corridoMeta - corrido) > 0.0005 || corrido) {
      corrido += (corridoMeta - corrido) * (reduce ? 1 : 0.1);
      if (Math.abs(corrido) < 0.0005 && !corridoMeta) { corrido = 0; camara.clearViewOffset(); }
      else { const w = lienzo.clientWidth, h = lienzo.clientHeight; camara.setViewOffset(w, h, corrido * w, 0, w, h); }
    }
    const volando = vuelo.paso(t);
    if (!volando) controles.update();
    resaltes.paso();
    antesDeRender?.(camara);
    if (sombras > 0) { renderer.shadowMap.needsUpdate = true; sombras--; } // la escena no se mueve: sombra solo al arrancar
    // si el lienzo cambió de tamaño sin avisar (p. ej. en el celular al aparecer la ficha), se reajusta antes de dibujar
    if (lienzo.clientWidth !== tam.x || lienzo.clientHeight !== tam.y) { ajustar(); renderer.getSize(tam); }
    renderer.render(escena, camara);
    cuadro?.(camara);
  });
  return {
    vistas, anclas, camara, lienzo, espacios, escena, renderer,
    get volando() { return vuelo.activo; },
    // op.cerca (0 a 1): acercarse por la misma línea de la vista, para mirar de cerca sin que la foto se deforme
    ir(id, op = {}) {
      const v = vistas[id]; if (!v) return Promise.resolve();
      const pos = op.cerca ? v.pos.clone().lerp(v.mira, op.cerca) : v.pos;
      return vuelo.volar(pos, v.mira, fovPara(v.fov), op);
    },
    activar(si) { activo = si; if (si) ajustar(); },
    correr(f) { corridoMeta = f; },
    alCuadro(f) { cuadro = f; },
    señalar(x, y) {
      const r = lienzo.getBoundingClientRect();
      ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ptr, camara);
      const lista = [...espacios.filter((m) => m.material.opacity > 0.3), ...zonas];
      const hit = rayo.intersectObjects(lista, false)[0];
      // los espacios ganan aunque una zona quede delante por poco
      const esp = rayo.intersectObjects(espacios.filter((m) => m.material.opacity > 0.3), false)[0];
      return (esp && (!hit || esp.distance - hit.distance < 25) ? esp : hit)?.object.userData.id ?? null;
    },
    encender(id) { encendido = id; pintarEspacios(); },
    marcar(conjunto) { marcados = conjunto; pintarEspacios(); },
    existe: (id) => porId.has(id),
    // pinta la marca de un patrocinador en el panel (o lo deja otra vez "disponible" con null)
    async pintar(id, pat) {
      const m = porId.get(id); if (!m?.userData.rotulo) return;
      const r = m.userData.rotulo, pedido = (m.userData.pedido = (m.userData.pedido || 0) + 1);
      const logo = pat ? await cargarImagen(pat.logo) : null;
      if (pedido !== m.userData.pedido) return; // llegó otro cambio mientras cargaba el logo
      const nueva = pat ? texturaMarca({ ...pat, logo, proporcion: m.userData.proporcion, ancho: r.ancho, alto: r.alto }) : texturaEspacio(r);
      m.material.map.dispose(); m.material.map = nueva; m.material.needsUpdate = true;
      m.userData.marca = pat ? pat.marca || 'Asignado' : null;
      pintarEspacios();
    },
  };
}
