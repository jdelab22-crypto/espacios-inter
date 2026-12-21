// Patrocinios asignados a cada espacio (paneles 3D y superficies de los interiores).
// Se guardan en este navegador (localStorage): clave "seccion:id" → { marca, fondo, texto, logo }.
// Los logos van aparte, una sola vez cada uno, para no llenar el almacenamiento al aplicar a un grupo.
const CLAVE = 'espacios-inter:patrocinios:v1';
let datos = leer();
const oyentes = new Set();

function leer() {
  try { const d = JSON.parse(localStorage.getItem(CLAVE)); if (d?.espacios && d?.logos) return d; } catch { /* nada guardado */ }
  return { espacios: {}, logos: {} };
}
function guardar() {
  // los logos que ya nadie usa se borran
  const usados = new Set(Object.values(datos.espacios).map((p) => p.logo).filter(Boolean));
  for (const k of Object.keys(datos.logos)) if (!usados.has(k)) delete datos.logos[k];
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); return true; } catch { return false; }
}
const huella = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i += 7) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return 'l' + (h >>> 0).toString(36) + s.length.toString(36); };

// devuelve el patrocinio listo para pintar (con el logo como dataURL) o null
export function de(seccion, id) {
  const p = datos.espacios[`${seccion}:${id}`]; if (!p) return null;
  return { ...p, logo: p.logo ? datos.logos[p.logo] || null : null };
}
export function todos(seccion) {
  return Object.keys(datos.espacios).filter((k) => k.startsWith(seccion + ':')).map((k) => [k.slice(seccion.length + 1), de(seccion, k.slice(seccion.length + 1))]);
}
// poner(seccion, ids, patrocinio | null): asigna (o libera) uno o varios espacios a la vez
export function poner(seccion, ids, p) {
  let logo = null;
  if (p?.logo) { logo = huella(p.logo); datos.logos[logo] = p.logo; }
  for (const id of [].concat(ids)) {
    if (p && (p.marca || p.logo)) datos.espacios[`${seccion}:${id}`] = { marca: (p.marca || '').trim(), fondo: p.fondo, texto: p.texto, logo };
    else delete datos.espacios[`${seccion}:${id}`];
  }
  const ok = guardar();
  oyentes.forEach((f) => f(seccion, [].concat(ids)));
  return ok;
}
// marcas ya usadas en la sección (para volver a ponerlas con un clic)
export function recientes() {
  const vistos = new Map();
  for (const p of Object.values(datos.espacios)) {
    const k = `${p.marca}|${p.fondo}|${p.texto}|${p.logo}`;
    if (!vistos.has(k)) vistos.set(k, { ...p, logo: p.logo ? datos.logos[p.logo] || null : null });
  }
  return [...vistos.values()].slice(-8);
}
export const alCambiar = (f) => oyentes.add(f);

// achica el logo subido (máx. 512 px) y lo deja como PNG en dataURL
export function leerLogo(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL('image/png'));
    };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')); };
    im.src = url;
  });
}
