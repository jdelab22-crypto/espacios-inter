// Apertura: una línea dorada dibuja la silueta del escudo, el escudo sale en 3D girando con todo su espesor, le pasa
// un brillo y al final su silueta se abre como una ventana: se atraviesa el escudo para entrar a la página.
// Una vez por visita; se salta con un clic o una tecla; con "reducir movimiento" no aparece.
(() => {
  const ap = document.querySelector('[data-apertura]'); if (!ap) return;
  let visto = false; try { visto = sessionStorage.getItem('espacios-inter:apertura') === '2'; } catch { /* sin almacenamiento */ }
  if (visto || matchMedia('(prefers-reduced-motion: reduce)').matches) { ap.remove(); return; }
  try { sessionStorage.setItem('espacios-inter:apertura', '2'); } catch { /* igual */ }
  const raiz = document.documentElement, $ = (s) => ap.querySelector(s);
  raiz.classList.add('con-apertura');
  const silueta = new Path2D('M39 2H481V290L517 322L481 346C481 385 468 402 440 414L260 494L80 414C52 402 39 385 39 346L3 322L39 290Z');
  const lienzo = $('canvas'), g = lienzo.getContext('2d'), escudo = $('.ap-escudo'), giro = $('.ap-giro');
  // el espesor: capas doradas oscuras detrás de la de adelante
  for (let i = 12; i >= 1; i--) { const c = document.createElement('i'); c.className = 'ap-capa'; c.style.transform = `translateZ(${-i * 1.6}px)`; giro.prepend(c); }
  document.querySelectorAll('.ap-titulo span').forEach((p, j) => { p.innerHTML = [...p.textContent].map((l, k) => `<b style="--k:${k + j * 7}">${l}</b>`).join(''); });
  let w = 0, h = 0, dpr = 1; const medir = () => { dpr = Math.min(2, devicePixelRatio); w = innerWidth; h = innerHeight; lienzo.width = w * dpr; lienzo.height = h * dpr; }; medir(); addEventListener('resize', medir);
  const LARGO = 1790; // perímetro de la silueta
  const tramo = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), sale = (k) => 1 - (1 - k) ** 4, dentro = (k) => k * k * k * (k * (k * 6 - 15) + 10);
  const chispas = Array.from({ length: 46 }, () => ({ a: Math.random() * 6.28, v: 120 + Math.random() * 380, r: 0.6 + Math.random() * 1.7, d: Math.random() * 0.35 }));
  let t0 = 0, salto = 0, fin = false; const ABRE = 2650, TOTAL = 3900;
  function cuadro(ahora) {
    if (fin) return; if (!t0) t0 = ahora;
    const t = ahora - t0 + salto, r = escudo.getBoundingClientRect(), k0 = escudo.offsetWidth / 520, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const halo = tramo(t, 500, 1700) * (1 - tramo(t, ABRE, ABRE + 500)); // luz cálida detrás
    if (halo) { const q = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.42); q.addColorStop(0, `rgba(233,206,169,${0.2 * halo})`); q.addColorStop(1, 'rgba(233,206,169,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    const e = dentro(tramo(t, ABRE, TOTAL - 150)), abre = e > 0 ? Math.exp(Math.log(Math.max(w, h) / (300 * k0) * 3.4) * e) : 1; // de su tamaño a llenar la pantalla
    g.translate(cx, cy); g.scale(k0 * abre, k0 * abre); g.translate(-260, -248);
    if (e > 0) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.globalAlpha = Math.min(1, tramo(t, ABRE, ABRE + 260)); g.fill(silueta); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    const traza = dentro(tramo(t, 80, 1050)), apaga = t < ABRE ? 1 - 0.85 * tramo(t, 1300, 1800) : 1;
    g.strokeStyle = '#e9cea9'; g.lineJoin = 'round';
    for (const [grueso, alfa] of [[11, 0.14], [3.2, 1]]) { g.lineWidth = grueso / Math.min(abre, 7) ** 0.7; g.globalAlpha = alfa * apaga * (1 - tramo(t, TOTAL - 500, TOTAL - 150)); g.setLineDash([LARGO / 2 * traza, LARGO]); g.lineDashOffset = 0; g.stroke(silueta); g.lineDashOffset = -LARGO / 2; g.stroke(silueta); }
    g.setLineDash([]); g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const golpe = (t - 1500) / 1000; // chispas doradas cuando el escudo cae en su sitio
    if (golpe > 0 && golpe < 1.3) for (const c of chispas) { const q = golpe - c.d; if (q <= 0 || q > 1) continue; const d = r.width * 0.42 + c.v * sale(q); g.globalAlpha = (1 - q) * 0.9; g.fillStyle = '#e9cea9'; g.fillRect(cx + Math.cos(c.a) * d, cy + Math.sin(c.a) * d + q * q * 60, c.r, c.r); }
    g.globalAlpha = 1;
    // el escudo: llega girando, se asienta y se viene encima al abrirse
    const kg = sale(tramo(t, 620, 1950)), v = 1 + 0.5 * e * 3, sal = tramo(t, ABRE, ABRE + 420);
    giro.style.transform = `translateZ(${-420 * (1 - kg)}px) rotateY(${-400 * (1 - kg) + 7 * Math.sin((t - 1950) / 700) * tramo(t, 1950, 2300)}deg) rotateX(${14 * (1 - kg)}deg) scale(${v})`;
    giro.style.opacity = Math.min(tramo(t, 620, 900), 1 - sal);
    if (t > 1150) ap.classList.add('letras'); if (t > 1750) ap.classList.add('brilla');
    if (t > ABRE - 60 && !ap.classList.contains('abre')) { ap.classList.add('abre'); raiz.classList.add('entrando-pagina'); raiz.classList.remove('con-apertura'); }
    if (t >= TOTAL) return cerrar();
    requestAnimationFrame(cuadro);
  }
  function cerrar() { fin = true; removeEventListener('resize', medir); raiz.classList.remove('con-apertura'); ap.remove(); dispatchEvent(new Event('apertura:fin')); }
  const saltar = () => { if (t0) { const t = performance.now() - t0 + salto; if (t < ABRE) salto += ABRE - t; } }; // no corta: pasa derecho a la salida
  ap.addEventListener('click', saltar); addEventListener('keydown', saltar, { once: true });
  const img = $('.ap-cara'), arrancar = () => { if (!t0) requestAnimationFrame(cuadro); };
  img.decode?.().then(arrancar, arrancar); setTimeout(arrancar, 900);
  setTimeout(() => fin || cerrar(), 9000); // por si la pestaña quedó quieta
})();
