// Tablero. Muestra datos-tablero.json (lo genera `python -m pipeline`) o un archivo del usuario.
// Los cálculos están en analisis.js; aquí solo se dibuja.
import { GRANDE, LIMITE, adivinar, concentracion, construir, decidir, grupo, leerCSV, nivel, resumir as medir, separar } from './analisis.js';

(async () => {
  const REMOTO = 'https://raw.githubusercontent.com/Nekoyanten/exportaciones-narino/main/docs/datos-tablero.json';
  const PROPIOS = 'Mis datos';
  const $ = (id) => document.getElementById(id);
  const texto = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d = 1) => v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => `${num(v * 100, d)}\u00a0%`;
  const dinero = (v) => estado.propio ? (v >= 1e6 ? `${num(v / 1e6)}\u00a0mill.` : num(v, v < 1000 && v % 1 ? 1 : 0)) : (v >= 1e9 ? `US$${num(v / 1e9)} mil mill.` : v >= 1e6 ? `US$${num(v / 1e6, v < 1e8 ? 1 : 0)} mill.` : `US$${num(v, 0)}`);

  // La copia de la rama principal es la más reciente; la local sirve de respaldo.
  const leer = async (url) => {
    const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };
  let datos;
  try {
    datos = location.hostname.endsWith('github.io') ? await leer(REMOTO).catch(() => leer('datos-tablero.json')) : await leer('datos-tablero.json');
  } catch {
    $('corte').textContent = 'No fue posible cargar los datos. Recarga la página en unos minutos.';
    return;
  }

  const enLetras = (mes, estilo = 'long') => { const [a, m] = mes.split('-').map(Number); return new Intl.DateTimeFormat('es', { month: estilo, year: 'numeric' }).format(new Date(a, m - 1)); };
  const resumir = (ambito, producto) => medir(datos.ambitos[ambito].destinos, producto, estado.frecuente);
  const ventasPorProducto = (ambito) => {
    const m = new Map();
    for (const [, prod, fob] of datos.ambitos[ambito].destinos) m.set(prod, (m.get(prod) ?? 0) + fob);
    return [...m].sort((a, b) => (a[0] === 'Otros productos') - (b[0] === 'Otros productos') || b[1] - a[1]);
  };

  const estado = { ambito: 'Nariño', producto: '', todos: false, propio: null, frecuente: 9 };
  const corte = () => (estado.propio ? estado.propio.hasta : datos.hasta)?.split('-').map(Number) ?? [];
  const nombres = Object.keys(datos.ambitos).filter((n) => n !== 'Colombia' && datos.ambitos[n].destinos.length).sort((a, b) => a.localeCompare(b, 'es'));
  $('ambito').innerHTML = ['Colombia', ...nombres].map((n) => `<option>${texto(n)}</option>`).join('');
  $('ambito').value = estado.ambito;

  function titular(r) {
    const { ambito, producto, propio } = estado, n = Math.min(3, r.lista.length);
    const parte = pct(r.lista.slice(0, n).reduce((s, p) => s + p.parte, 0), 0);
    const quien = propio ? ['Un solo comprador concentra', 'Dos compradores concentran', 'Tres compradores concentran'][n - 1] : ['Un solo país compra', 'Dos países compran', 'Tres países compran'][n - 1];
    const cuanto = r.lista.length <= 3 ? 'todo' : `el ${parte}`;
    const cien = Math.round(r.lista.slice(0, 3).reduce((s, p) => s + p.parte, 0) * 100);
    if (!propio && r.lista.length > 3 && producto !== 'Otros productos') return `${producto ? `${producto}: de` : 'De'} cada 100 dólares que ${producto ? 'vende' : 'exporta'} ${ambito}, ${cien} los pagan tres países`;
    if (producto === 'Otros productos') return `${quien} ${cuanto} de los demás productos`;
    if (producto) return `${producto}: ${quien.toLowerCase()} ${cuanto}`;
    if (propio) return `${quien} ${r.lista.length <= 3 ? 'todas' : `el ${parte} de`} tus ventas`;
    return `${quien} ${cuanto} ${cuanto === 'todo' ? '' : 'de '}lo que exporta ${ambito}`;
  }

  function pintar() {
    const r = resumir(estado.ambito, estado.producto), { propio } = estado;
    const conFecha = !propio || propio.hasta != null;
    $('titular').textContent = titular(r);
    $('corte').textContent = !propio ? `Últimos 12 meses hasta ${enLetras(datos.hasta)}. Datos oficiales del DANE.`
      : `${propio.nombre}. ${conFecha ? (propio.desde === propio.hasta ? `Ventas de ${enLetras(propio.hasta)}.` : `Ventas de ${enLetras(propio.desde)} a ${enLetras(propio.hasta)}.`) : 'Todas las filas: no hay columna de fecha.'}`;
    $('leyenda-destinos').innerHTML = conFecha ? `<span><i class="fijo"></i>Compró ${estado.frecuente} ${estado.frecuente === 1 ? 'mes' : 'meses'} o más</span><span><i class="aveces"></i>Compró menos</span>` : '';
    $('n-estable').textContent = conFecha ? `Estable: parte del producto que va a compradores con ${estado.frecuente} o más meses de compra, de ${propio ? propio.ventana : 12}.` : '';
    const pocos = propio && conFecha && propio.ventana < 12;
    $('aviso').hidden = propio ? !pocos : r.total >= 20e6;
    $('aviso').textContent = pocos ? `Hay ${propio.ventana} ${propio.ventana === 1 ? 'mes' : 'meses'} de datos. Con 12 o más, el resultado no depende de la temporada.` : 'Son montos pequeños: un solo envío puede cambiar mucho estos porcentajes.';

    const previo = datos.ambitos[estado.ambito].previo;
    const cambio = r.total / previo - 1;
    const primero = r.lista[0];
    $('cifras').innerHTML = [
      [propio ? 'Ventas' : 'Exportaciones', dinero(r.total), estado.producto ? `${pct(r.total / resumir(estado.ambito).total)} del total` : previo ? `${pct(Math.abs(cambio), 0)} ${cambio >= 0 ? 'más' : 'menos'} que en los 12 meses anteriores` : ''],
      [propio ? 'Principal comprador' : 'Principal destino', pct(primero.parte), primero.nombre],
      ['Concentración (HHI)', num(r.hhi, 3), `${nivel(r.hhi)}. Como tener ${num(1 / r.hhi)} compradores iguales`],
      conFecha ? ['Compradores frecuentes', pct(r.estable, 0), `de las ventas va a ${propio ? 'quienes' : 'países que'} compraron ${estado.frecuente} ${estado.frecuente === 1 ? 'mes' : 'meses'} o más`] : ['Compradores', num(r.lista.length, 0), 'en el archivo'],
    ].map(([t, v, s]) => `<div><dt>${t}</dt><dd class="numero">${v}</dd><dd>${texto(s)}</dd></div>`).join('');

    pintarDestinos(r);
    pintarCinta(r, conFecha);
    pintarDecisiones(r, conFecha);
    const ambito = datos.ambitos[estado.ambito], conProducto = !propio || propio.conProducto;
    $('l-ambito').hidden = !!propio; $('l-producto').hidden = !conProducto;
    document.querySelector('.filtros').hidden = !!propio && !conProducto;
    $('solo-dane').hidden = !!propio; $('proceso').hidden = !!propio; $('limpieza').hidden = !propio;
    $('fuente').textContent = propio ? 'Tu archivo se analizó en este equipo. No se envió ni se guardó.' : 'Fuente: DANE, microdatos de exportaciones.';
    const mostrar = (id, ver, dibujar) => { $(id).hidden = !ver; if (ver) dibujar(); $(id).parentElement.classList.toggle('sola', !ver); };
    mostrar('a-estabilidad', conProducto, pintarEstabilidad);
    mostrar('a-historia', ambito.hhi.length > 1, pintarHistoria);
    $('a-anios').hidden = !Object.keys(ambito.productos).length;
    if (!$('a-anios').hidden) pintarAnios();
    if (!propio) pintarComparacion();
    prepararSimulador(r);
  }

  function pintarDestinos({ lista }) {
    const conFecha = !estado.propio || estado.propio.hasta != null;
    const ver = estado.todos ? lista : lista.slice(0, 8);
    $('destinos').innerHTML = `<table><thead><tr><th scope="col">${estado.propio ? 'Comprador' : 'País'}</th><th scope="col" class="celda"><span hidden>Barra</span></th><th scope="col">Parte</th><th scope="col">Valor</th>${conFecha ? '<th scope="col">Meses</th>' : ''}</tr></thead><tbody>${ver.map((p) => `<tr><th scope="row" style="text-align:left">${texto(p.nombre)}</th><td class="celda" aria-hidden="true"><span class="barra ${!conFecha || p.meses >= estado.frecuente ? 'fijo' : 'aveces'}" style="width:${p.parte / lista[0].parte * 100}%"></span></td><td>${pct(p.parte)}</td><td>${estado.propio ? dinero(p.valor) : num(p.valor / 1e6)}</td>${conFecha ? `<td>${p.meses}/${estado.propio?.ventana ?? 12}</td>` : ''}</tr>`).join('')}</tbody></table>
      <p class="apoyo" style="margin:.5rem 0 0">${estado.propio ? '' : 'Valor en millones de US$. '}${conFecha ? 'Meses: en cuántos compró.' : ''}</p>
      ${lista.length > 8 ? `<button type="button" class="mas" aria-expanded="${estado.todos}">${estado.todos ? 'Ver solo los primeros 8' : `Ver los ${lista.length}`}</button>` : ''}`;
    $('destinos').querySelector('.mas')?.addEventListener('click', () => { estado.todos = !estado.todos; pintarDestinos({ lista }); $('destinos').querySelector('.mas').focus(); });
  }

  function pintarEstabilidad() {
    const total = resumir(estado.ambito).total;
    $('estabilidad').innerHTML = `<table><thead><tr><th scope="col">Producto</th><th scope="col">De las ventas</th>${corte().length ? '<th scope="col">Estable</th>' : ''}<th scope="col">Principal comprador</th></tr></thead><tbody>${ventasPorProducto(estado.ambito).map(([p, v]) => {
      const r = resumir(estado.ambito, p);
      return `<tr class="${p === estado.producto ? 'actual' : ''}"><th scope="row" style="text-align:left">${texto(p)}</th><td>${pct(v / total)}</td>${corte().length ? `<td>${pct(r.estable, 0)}</td>` : ''}<td>${texto(r.lista[0].nombre)} (${pct(r.lista[0].parte, 0)})</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  // --- Gráficas en SVG -------------------------------------------------------
  const COLORES = ['var(--fijo)', 'var(--aveces)', 'var(--mar)'];
  const PROPIO = { 'Café': 'var(--cafe)', 'Aceite de palma': 'var(--palma)', 'Pescado congelado': 'var(--mar)' };
  const GRUPO = { cuidar: 'var(--fijo)', asegurar: 'var(--barniz)', crecer: 'var(--palma)', ocasional: 'var(--resto)' };
  function escala(max, pasos = 4) {
    const bruto = max / pasos, base = 10 ** Math.floor(Math.log10(bruto));
    const paso = [1, 2, 2.5, 5, 10].map((k) => k * base).find((k) => k >= bruto);
    return { paso, tope: Math.ceil(max / paso) * paso };
  }

  function pintarAnios() {
    const [anioCorte, mesCorte] = corte();
    const p = datos.ambitos[estado.ambito].productos;
    const anios = [...new Set(Object.values(p).flatMap((x) => Object.keys(x)))].sort();
    const suma = (x) => Object.values(x).reduce((a, b) => a + b, 0);
    const orden = Object.keys(p).filter((k) => k !== 'Otros productos').sort((a, b) => suma(p[b]) - suma(p[a])).slice(0, 3);
    const libres = COLORES.filter((c) => !orden.some((k) => PROPIO[k] === c));
    const series = orden.map((k) => [k, p[k], PROPIO[k] ?? libres.shift()]);
    const resto = Object.fromEntries(anios.map((a) => [a, Object.keys(p).filter((k) => !orden.includes(k)).reduce((s, k) => s + (p[k][a] ?? 0), 0)]));
    series.push(['Todo lo demás', resto, 'var(--resto)']);
    const mayor = Math.max(...anios.map((a) => series.reduce((s, [, x]) => s + (x[a] ?? 0), 0)));
    const [div, nota] = !estado.propio || mayor >= 1e7 ? [1e6, 'Millones'] : mayor >= 1e4 ? [1e3, 'Miles'] : [1, 'Valor'];
    $('leyenda-anios').innerHTML = series.map(([k, , c]) => `<span><i style="background:${c}"></i>${texto(k)}</span>`).join('') + `<span>${estado.propio ? nota : 'Millones de US$'}${mesCorte < 12 ? `. *${anioCorte}: solo hasta el mes ${mesCorte}` : ''}</span>`;

    const movil = innerWidth <= 480, W = movil ? 640 : 1160, H = movil ? 420 : 330, izq = movil ? 62 : 52;
    const totales = anios.map((a) => series.reduce((s, [, x]) => s + (x[a] ?? 0), 0) / div);
    const { paso, tope } = escala(Math.max(...totales));
    const y = (v) => H - 28 - v / tope * (H - 40), ancho = (W - izq) / anios.length;
    let s = '';
    for (let v = 0; v <= tope + 1e-9; v += paso) s += `<line class="eje" x1="${izq}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end">${num(v, paso < 1 ? 2 : 0)}</text>`;
    anios.forEach((a, i) => {
      let base = 0; const x = izq + i * ancho + ancho * 0.17;
      const detalle = [`${a}: ${num(totales[i])} (${nota.toLowerCase()})`, ...series.map(([k, d]) => `${k}: ${num((d[a] ?? 0) / div)}`)].join('\n');
      s += `<g data-globo="${texto(detalle)}"><rect x="${izq + i * ancho}" y="0" width="${ancho}" height="${H - 28}" fill="transparent"/>`;
      for (const [, d, c] of series) {
        const v = (d[a] ?? 0) / div; if (!v) continue;
        s += `<rect x="${x}" y="${y(base + v)}" width="${ancho * 0.66}" height="${Math.max(y(base) - y(base + v) - 1.5, 0.5)}" fill="${c}"/>`;
        base += v;
      }
      const nombre = Number(a) === anioCorte && mesCorte < 12 ? `${a}*` : a;
      if (!movil || anios.length < 7 || i % 3 === anios.length % 3 - 1 || (anios.length % 3 === 0 && i % 3 === 2)) s += `<text x="${x + ancho * 0.33}" y="${H - 6}" text-anchor="middle">${nombre}</text>`;
      s += '</g>';
    });
    $('anios').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas por año de ${texto(estado.ambito)}. En ${nota.toLowerCase()}: ${num(totales[0])} en ${anios[0]}, ${num(totales.at(-1))} en ${anios.at(-1)}${mesCorte < 12 ? ', año incompleto' : ''}.">${s}</svg>`;
  }

  function pintarHistoria() {
    const [anioCorte, mesCorte] = corte(), esPais = estado.ambito === 'Colombia' || !!estado.propio;
    const propio = datos.ambitos[estado.ambito].hhi, pais = esPais ? propio : datos.ambitos.Colombia.hhi;
    const n = pais.length, W = 600, H = 330, izq = 46, der = 96;
    const fecha = (i) => { const m = anioCorte * 12 + mesCorte - 1 - (n - 1 - i); return [Math.floor(m / 12), m % 12]; };
    const { paso, tope } = escala(Math.max(...propio, ...pais, 0.2));
    const x = (i) => izq + i / (n - 1) * (W - izq - der), y = (v) => H - 30 - v / tope * (H - 45);
    let s = '';
    for (let v = 0; v <= tope + 1e-9; v += paso) s += `<line class="eje" x1="${izq}" x2="${W - der}" y1="${y(v)}" y2="${y(v)}"/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end">${num(v, paso < 0.1 ? 2 : 1)}</text>`;
    for (let i = 0; i < n; i++) { const [a, m] = fecha(i); if (n > 60 ? m === 0 && a % 3 === 0 : n > 14 ? m === 0 : i === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${n > 14 ? a : enLetras(`${a}-${m + 1}`, 'short')}</text>`; }
    s += `<line x1="${izq}" x2="${W - der}" y1="${y(LIMITE)}" y2="${y(LIMITE)}" stroke="var(--barniz)" stroke-width="1.5" stroke-dasharray="6 4"/><text class="anota" x="${izq + 6}" y="${y(LIMITE) - 6}">Alta desde 0,18</text>`;
    const linea = (d, color, grosor) => {
      let trazo = '', abierto = false;
      d.forEach((v, i) => { if (v == null) { abierto = false; return; } trazo += `${abierto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; abierto = true; });
      return `<path d="${trazo}" fill="none" stroke="${color}" stroke-width="${grosor}"/>`;
    };
    if (!esPais) s += linea(pais, 'var(--resto)', 2);
    s += linea(propio, 'var(--fijo)', 2.5);
    // Señala el punto más alto: es lo primero que alguien pregunta al ver la línea.
    const pico = propio.reduce((m, v, i) => (v != null && (m < 0 || v > propio[m]) ? i : m), -1);
    if (pico >= 0 && propio[pico] > LIMITE && pico < n - 3) {
      const [a, m] = fecha(pico), mes = new Intl.DateTimeFormat('es', { month: 'short', year: 'numeric' }).format(new Date(a, m));
      const ax = x(pico), ay = y(propio[pico]), izqda = ax > (W - der) * 0.62;
      s += `<circle cx="${ax}" cy="${ay}" r="3.5" fill="var(--fijo)"/><text class="anota" x="${ax + (izqda ? -8 : 8)}" y="${ay + 4}" text-anchor="${izqda ? 'end' : 'start'}">Pico: ${num(propio[pico], 3)}, ${mes}</text>`;
    }
    let y1 = y(propio.at(-1) ?? 0), y2 = y(pais.at(-1));
    if (!esPais && Math.abs(y1 - y2) < 18) { const m = (y1 + y2) / 2, signo = y1 <= y2 ? 1 : -1; y1 = m - 9 * signo; y2 = m + 9 * signo; }
    const corto = estado.ambito.length > 11 ? 'Selección' : estado.ambito;
    s += `<text class="nombre" x="${W - der + 8}" y="${y1 + 4}">${texto(corto)}</text>`;
    if (!esPais) s += `<text x="${W - der + 8}" y="${y2 + 4}">Colombia</text>`;
    s += '<line id="guia" stroke="var(--tinta)" y1="0" y2="300" visibility="hidden"/>';
    $('historia').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Concentración de ${texto(estado.ambito)} desde ${fecha(0)[0]}. Hoy: ${num(propio.at(-1) ?? 0, 3)}.${esPais ? '' : ` Colombia: ${num(pais.at(-1), 3)}.`} Desde 0,18 es alta.">${s}</svg>`;
    const svg = $('historia').firstElementChild, guia = svg.querySelector('#guia');
    svg.onpointermove = (e) => {
      const caja = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - caja.left) / caja.width * W - izq) / (W - izq - der) * (n - 1))));
      const [a, m] = fecha(i);
      guia.setAttribute('x1', x(i)); guia.setAttribute('x2', x(i)); guia.setAttribute('visibility', 'visible');
      const mes = new Intl.DateTimeFormat('es', { month: 'short', year: 'numeric' }).format(new Date(a, m));
      globo(e, `12 meses hasta ${mes}\n${estado.ambito}: ${propio[i] == null ? 'sin ventas' : num(propio[i], 3)}${esPais ? '' : `\nColombia: ${num(pais[i], 3)}`}`);
    };
    svg.onpointerleave = () => { guia.setAttribute('visibility', 'hidden'); $('globo').hidden = true; };
  }

  const comparables = nombres.map((nombre) => ({ nombre, ...resumir(nombre) })).filter((d) => d.total > 20e6).sort((a, b) => b.hhi - a.hhi);
  function pintarComparacion() {
    $('comparacion').innerHTML = `<table><tbody>${comparables.map((d) => `<tr class="${d.nombre === estado.ambito ? 'actual' : ''}"><th scope="row" style="text-align:left"><button type="button">${texto(d.nombre)}</button></th><td class="celda" aria-hidden="true"><span class="barra" style="width:${d.hhi / comparables[0].hhi * 100}%;height:.8rem;background:${d.nombre === estado.ambito ? 'var(--fijo)' : 'var(--resto)'}"></span></td><td>${num(d.hhi, 3)}</td></tr>`).join('')}</tbody></table>`;
    $('comparacion').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { cambiarAmbito(b.textContent); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('ambito').focus({ preventScroll: true }); }));
  }


  // --- Portada: la cinta de 100 dólares ----------------------------------------
  // Cada cuadro es un dólar de cada 100. El color dice en qué grupo de la matriz cae el comprador.
  function pintarCinta(r, conFecha) {
    const f = conFecha ? estado.frecuente : 0, movil = innerWidth <= 480;
    const visibles = r.lista.filter((p, i) => i < 6 && p.parte >= 0.03);
    const resto = r.lista.slice(visibles.length);
    const partes = [...visibles.map((p) => p.parte), resto.reduce((s, p) => s + p.parte, 0)];
    const cuadros = partes.map((v) => Math.floor(v * 100)); // mayor residuo: los cuadros suman exactamente 100
    partes.map((v, i) => [v * 100 - cuadros[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - cuadros.reduce((a, b) => a + b, 0)).forEach(([, i]) => cuadros[i]++);
    const W = movil ? 640 : 1180, alto = movil ? 70 : 64, arriba = movil ? 34 : 26, hueco = movil ? 1 : 2, corte = movil ? 7 : 9;
    const grupos = cuadros.filter(Boolean).length, ancho = (W - 99 * hueco - (grupos - 1) * (corte - hueco)) / 100;
    let s = '', x = 0;
    cuadros.forEach((c, i) => {
      if (!c) return;
      const p = visibles[i], color = p ? GRUPO[grupo(p, f)] : 'var(--resto)', desde = x;
      for (let k = 0; k < c; k++) { s += `<rect x="${x.toFixed(2)}" y="${arriba}" width="${ancho.toFixed(2)}" height="${alto}" fill="${color}"${p ? '' : ' opacity=".55"'}/>`; x += ancho + hueco; }
      const largo = x - hueco - desde, rotulo = p ? `${p.nombre} ${c}` : `Otros ${c}`;
      if (largo > rotulo.length * (movil ? 12 : 8.2)) s += `<text x="${desde}" y="${arriba - 9}" style="font:600 ${movil ? 22 : 15}px var(--sans);fill:var(--tinta)">${texto(rotulo)}</text>`;
      x += corte - hueco;
    });
    $('cinta-dibujo').innerHTML = `<svg viewBox="0 0 ${W} ${arriba + alto}" role="img" aria-label="De cada 100 dólares: ${visibles.map((p, i) => `${texto(p.nombre)} ${cuadros[i]}`).join(', ')}, otros ${cuadros.at(-1)}.">${s}</svg>`;
    const unidad = estado.propio ? 'Cada cuadro es 1 de cada 100 que vendes.' : 'Cada cuadro es un dólar de cada 100 exportados.';
    $('cinta-leyenda').innerHTML = visibles.map((p, i) => `<span><i style="background:${GRUPO[grupo(p, f)]}"></i>${texto(p.nombre)} <b>${cuadros[i]}</b></span>`).join('')
      + (resto.length ? `<span><i style="background:var(--resto);opacity:.55"></i>Otros ${resto.length} ${estado.propio ? (resto.length === 1 ? 'comprador' : 'compradores') : (resto.length === 1 ? 'país' : 'países')} <b>${cuadros.at(-1)}</b></span>` : '')
      + `<span class="nota">${unidad} ${conFecha ? `Violeta: compra casi todos los meses. Coral: pesa mucho pero compra pocos meses, así que es el ingreso menos seguro.` : ''}</span>`;
    $('cinta').hidden = false;
  }

  // --- Qué hacer con esto ---------------------------------------------------------
  const listar = (l, max = 3) => {
    const n = l.map((p) => texto(p.nombre));
    if (n.length <= max) return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0];
    return `${n.slice(0, max).join(', ')} y ${n.length - max} más`;
  };
  const rango = (l) => { const m = l.map((p) => p.meses), a = Math.min(...m), b = Math.max(...m); return a === b ? `${a}` : b === a + 1 ? `${a} o ${b}` : `${a} a ${b}`; };
  const cifra = (t) => `<span class="cifra">${t}</span>`;

  function pintarDecisiones(r, conFecha) {
    const f = conFecha ? estado.frecuente : 0, propio = !!estado.propio;
    const quien = propio ? 'comprador' : 'país', quienes = propio ? 'compradores' : 'países';
    const d = decidir(r, { frecuente: f });
    const items = [];
    for (const a of d.acciones) {
      if (a.tipo === 'asegurar') {
        const n = a.compradores.length;
        items.push([`Asegurar a ${listar(a.compradores)}`, `${n === 1 ? 'Paga' : `Entre ${n === 2 ? 'los dos' : `los ${n}`} pagan`} el ${cifra(pct(a.parte, 0))} de las ventas, pero ${n === 1 ? 'compró' : 'compraron'} solo ${rango(a.compradores)} meses del último año. Un contrato anual o pedidos programados vuelven predecible ese ingreso.`]);
      } else if (a.tipo === 'principal') {
        const p = a.comprador, vista = caidaVista(p.nombre);
        const golpe = vista != null ? -vista : 0.5;
        items.push([`Prepararse por si ${texto(p.nombre)} compra menos`, `Paga el ${cifra(pct(p.parte, 1))} de las ventas. ${vista != null ? `La peor caída que ha tenido de un año a otro fue ${pct(golpe, 0)}: hoy serían` : 'Si comprara la mitad, serían'} ${cifra(dinero(p.valor * golpe))} menos, el ${pct(p.parte * golpe, 0)} del total. Conviene que no siga creciendo más rápido que los demás.`]);
        const prod = productoFragil(r);
        if (prod) items.push([`${texto(prod.nombre)}: depende de ${texto(prod.top.nombre)}`, `Es el ${pct(prod.parte, 0)} de las ventas y ${texto(prod.top.nombre)} compra el ${cifra(pct(prod.top.parte, 0))}. ${conFecha ? `Solo el ${pct(prod.estable, 0)} va a ${quienes} que compran casi todos los meses. ` : ''}Es el producto que más necesita ${quienes} nuevos.`]);
      } else if (a.tipo === 'diversificar') {
        const grandote = a.crecimiento > 3 ? ' Es una meta grande: puede tomar varios años.' : '';
        items.push([`Meta: bajar la concentración a ${num(a.objetivo, 2)}`, `Se logra si ${a.desdeCrecer ? `los ${quienes} que ya compran casi todos los meses pero pesan poco (${listar(a.base)})` : `los ${quienes} fuera de los tres primeros`} compran ${cifra(dinero(a.extra))} más al año, ${pct(a.crecimiento, 0)} más de lo que compran hoy. Crecer con quien ya compra es más fácil que conseguir un ${quien} nuevo.${grandote}`]);
      } else if (a.tipo === 'mantener') {
        items.push(['La concentración está bajo control', `El HHI es ${cifra(num(a.hhi, 3))}. Ningún ${quien} por sí solo pone en riesgo las ventas. Basta con revisar cada trimestre que siga así.`]);
      } else if (a.tipo === 'crecer' && !d.meta) {
        items.push([`Ofrecer más a ${listar(a.compradores)}`, a.compradores.length === 1 ? `Compra casi todos los meses y paga el ${cifra(pct(a.parte, 0))}. Ya confía en ti: es a quien primero ofrecer más volumen.` : `Compran casi todos los meses y juntos pagan el ${cifra(pct(a.parte, 0))}. Son los primeros a quienes ofrecer más volumen.`]);
      }
    }
    if (!items.length) items.push(['Hace falta más información', `Con un solo ${quien} no hay a quién comparar. Agrega más ventas o más meses.`]);
    $('acciones').innerHTML = items.slice(0, 4).map(([t, p]) => `<li><div><h3>${t}</h3><p>${p}</p></div></li>`).join('');
    $('a-matriz').hidden = !conFecha;
    document.querySelector('.decidir').classList.toggle('sola', !conFecha);
    if (conFecha) pintarMatriz(r, f, propio ? estado.propio.ventana : 12);
  }

  // El producto de peso (10 % o más) con menos compras estables. Solo sin filtro de producto.
  function productoFragil(r) {
    if (estado.producto || (estado.propio && !estado.propio.conProducto)) return null;
    const conFecha = !estado.propio || estado.propio.hasta != null;
    const l = ventasPorProducto(estado.ambito).filter(([p, v]) => p !== 'Otros productos' && v / r.total >= 0.1)
      .map(([nombre, v]) => { const x = resumir(estado.ambito, nombre); return { nombre, parte: v / r.total, estable: x.estable, top: x.lista[0] }; })
      .filter((p) => p.top.parte >= 0.5 || (conFecha && p.estable < 0.25));
    return l.sort((a, b) => a.estable - b.estable)[0] ?? null;
  }

  function pintarMatriz(r, f, ventana) {
    const movil = innerWidth <= 480, W = 560, H = movil ? 560 : 470, izq = movil ? 58 : 46, der = 14, arriba = movil ? 62 : 50, abajo = movil ? 96 : 80;
    const tope = Math.max(0.1, Math.ceil(r.lista[0].parte / 0.6 * 10) / 10); // deja aire arriba del más grande
    const x = (m) => izq + (m - 0.5) / ventana * (W - izq - der);
    const y = (v) => arriba + (1 - Math.sqrt(v / tope)) * (H - arriba - abajo); // raíz: así se ven los pequeños
    let s = '';
    for (const v of [0.01, GRANDE, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1].filter((v) => v <= tope)) s += `<line class="eje" x1="${izq}" x2="${W - der}" y1="${y(v)}" y2="${y(v)}" ${v === GRANDE ? '' : 'stroke-dasharray="2 4"'}/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end">${num(v * 100, 0)}\u00a0%</text>`;
    for (let m = 1; m <= ventana; m++) if (!movil || m % 3 === 0 || m === 1) s += `<text x="${x(m)}" y="${H - abajo + 20}" text-anchor="middle">${m}</text>`;
    const xf = x(f - 0.5), yg = y(GRANDE);
    s += `<line x1="${xf}" x2="${xf}" y1="${arriba}" y2="${H - abajo}" stroke="var(--tinta)" stroke-width="1"/><line x1="${izq}" x2="${W - der}" y1="${yg}" y2="${yg}" stroke="var(--tinta)" stroke-width="1"/>`;
    // Los nombres de los cuadrantes van fuera del área de puntos, para no taparlos.
    const k = movil ? 1.3 : 1, esquina = (tx, ty, ancla, t1, t2) => `<text class="cuadrante" x="${tx}" y="${ty}" text-anchor="${ancla}">${t1}</text><text class="explica" x="${tx}" y="${ty + 16 * k}" text-anchor="${ancla}">${t2}</text>`;
    s += esquina(xf - 8, arriba - 26 * k, 'end', 'Asegurar', 'grandes e intermitentes');
    s += esquina(W - der, arriba - 26 * k, 'end', 'Cuidar', 'grandes y constantes');
    s += esquina(W - der, H - abajo + 44 * k, 'end', 'Hacer crecer', 'pequeños y constantes');
    s += esquina(xf - 8, H - abajo + 44 * k, 'end', 'Ocasionales', 'pequeños e intermitentes');
    const puestos = [], alto = movil ? 18 : 14, letra = movil ? 9.4 : 7.2;
    const choca = (a) => puestos.some((b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1);
    const puntos = [...r.lista].reverse(); // los grandes se dibujan encima
    for (const p of puntos) {
      const cx = x(p.meses), cy = y(Math.max(p.parte, 0.0005)), rad = 3.5 + Math.sqrt(p.parte) * 16, color = GRUPO[grupo(p, f)];
      s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${color}" fill-opacity="${p.parte >= 0.02 ? 0.9 : 0.45}" stroke="var(--papel)" stroke-width="1" data-globo="${texto(`${p.nombre}\n${pct(p.parte)} de las ventas\n${p.meses} de ${ventana} meses con compra`)}"/>`;
      puestos.push({ x1: cx - rad, x2: cx + rad, y1: cy - rad, y2: cy + rad });
    }
    for (const p of r.lista.filter((p) => p.parte >= 0.015).slice(0, 10)) {
      const cx = x(p.meses), cy = y(p.parte), rad = 3.5 + Math.sqrt(p.parte) * 16, w = p.nombre.length * letra;
      const opciones = [[cx + rad + 4, cy + 4, 'start'], [cx - rad - 4, cy + 4, 'end'], [cx + rad + 2, cy - rad - 2, 'start'], [cx - rad - 2, cy + rad + alto - 2, 'end'], [cx + rad + 2, cy + rad + alto - 2, 'start']];
      for (const [tx, ty, ancla] of opciones) {
        const caja = { x1: ancla === 'start' ? tx : tx - w, x2: ancla === 'start' ? tx + w : tx, y1: ty - alto + 3, y2: ty + 3 };
        if (caja.x1 < izq || caja.x2 > W || choca(caja)) continue;
        puestos.push(caja); s += `<text class="nombre" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${ancla}">${texto(p.nombre)}</text>`; break;
      }
    }
    $('matriz').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Matriz de compradores. ${['cuidar', 'asegurar', 'crecer', 'ocasional'].map((g) => `${g}: ${r.lista.filter((p) => grupo(p, f) === g).length}`).join(', ')}.">${s}</svg>`;
    $('matriz-nota').textContent = `Cada punto es un ${estado.propio ? 'comprador' : 'país'}; el tamaño es lo que compra. Abajo, en cuántos de los últimos ${ventana} meses compró. La línea vertical separa a quienes compraron ${f} meses o más; la horizontal, a quienes pesan el 5 % o más.`;
  }

  // --- Simulador --------------------------------------------------------------
  let actual;
  const caidaVista = (pais) => (estado.ambito === 'Nariño' && !estado.producto ? datos.caidas[pais] : undefined);
  function prepararSimulador(r) {
    actual = r;
    $('sim-pais').innerHTML = r.lista.slice(0, 15).map((p) => `<option>${texto(p.nombre)}</option>`).join('');
    ponerCaida();
  }
  function ponerCaida() {
    const vista = caidaVista($('sim-pais').value);
    $('sim-caida').value = vista == null ? 50 : Math.round(-vista * 100);
    simular();
  }
  function simular() {
    const pais = $('sim-pais').value, caida = $('sim-caida').value / 100;
    const p = actual.lista.find((x) => x.nombre === pais), perdida = p.valor * caida;
    const queda = concentracion(actual.lista.map((x) => (x === p ? x.valor - perdida : x.valor)));
    $('sim-valor').textContent = pct(caida, 0);
    $('sim-caida').setAttribute('aria-valuetext', `${pct(caida, 0)} menos`);
    $('sim-resultado').innerHTML = [['Venta perdida', dinero(perdida)], ['Golpe al total', pct(perdida / actual.total)], ['HHI después', num(queda, 3)]].map(([t, v]) => `<div><dt>${t}</dt><dd class="numero">${v}</dd></div>`).join('');
    const vista = caidaVista(pais);
    $('sim-nota').textContent = (vista != null ? `La peor caída que ya tuvo ${pais} de un año a otro fue ${pct(-vista, 0)}. ` : '')
      + (queda < actual.hhi && caida > 0 ? 'El HHI baja, pero no es una mejora: se vende menos.' : '');
  }

  // --- Eventos ----------------------------------------------------------------
  function globo(e, t) {
    const g = $('globo'); g.textContent = t; g.hidden = false;
    g.style.left = `${Math.max(8, Math.min(e.clientX + 14, innerWidth - g.offsetWidth - 8))}px`;
    g.style.top = `${Math.max(8, e.clientY - g.offsetHeight - 12)}px`;
  }
  function cambiarAmbito(nombre) {
    Object.assign(estado, { ambito: nombre, producto: '', todos: false });
    $('ambito').value = nombre;
    $('producto').innerHTML = `<option value="">Todos</option>${ventasPorProducto(nombre).map(([p]) => `<option>${texto(p)}</option>`).join('')}`;
    pintar();
  }
  $('ambito').addEventListener('change', (e) => cambiarAmbito(e.target.value));
  $('producto').addEventListener('change', (e) => { estado.producto = e.target.value; estado.todos = false; pintar(); });
  $('sim-pais').addEventListener('change', ponerCaida);
  $('sim-caida').addEventListener('input', simular);
  $('anios').addEventListener('pointermove', (e) => { const g = e.target.closest('[data-globo]'); if (g) globo(e, g.dataset.globo); });
  $('anios').addEventListener('pointerleave', () => { $('globo').hidden = true; });
  $('matriz').addEventListener('pointermove', (e) => { const g = e.target.closest('[data-globo]'); if (g) globo(e, g.dataset.globo); else $('globo').hidden = true; });
  $('matriz').addEventListener('pointerleave', () => { $('globo').hidden = true; });
  document.querySelector('.filtros').addEventListener('submit', (e) => e.preventDefault());

  // --- Archivo del usuario ------------------------------------------------------
  let hojas = [], nombreArchivo = '';
  const abrir = (ver) => { $('subir').hidden = !ver; $('abrir-subir').setAttribute('aria-expanded', ver); if (ver) $('t-subir').focus(); };
  const fallo = (t) => { $('error').hidden = !t; $('error').textContent = t ?? ''; };

  async function leerArchivo(archivo) {
    fallo(); $('columnas').hidden = true;
    try {
      if (archivo.size > 30e6) throw new Error('El archivo pesa más de 30 MB. Divídelo o quita columnas que no uses.');
      nombreArchivo = archivo.name;
      if (/\.xlsx$/i.test(archivo.name)) {
        const leidas = await window.readXlsxFile(archivo).catch(() => { throw new Error('No fue posible abrir el Excel. Si tiene contraseña, quítala; si no, guárdalo de nuevo como .xlsx.'); });
        hojas = leidas.map((h) => ({ nombre: h.sheet, filas: h.data }));
      } else if (/\.(csv|txt|tsv)$/i.test(archivo.name)) {
        const bytes = await archivo.arrayBuffer(); let t;
        try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { t = new TextDecoder('windows-1252').decode(bytes); }
        hojas = [{ nombre: 'CSV', filas: leerCSV(t) }];
      } else throw new Error(/\.xls$/i.test(archivo.name) ? 'Es un Excel antiguo (.xls). Ábrelo y guárdalo como .xlsx.' : 'Solo se pueden leer archivos .xlsx y .csv.');
      hojas = hojas.map((h) => { try { return { nombre: h.nombre, ...separar(h.filas) }; } catch { return null; } }).filter(Boolean);
      if (!hojas.length) throw new Error('No encontré una tabla. El archivo necesita una fila de títulos y al menos una de datos.');
      $('c-hoja').innerHTML = hojas.map((h, i) => `<option value="${i}">${texto(h.nombre)}</option>`).join('');
      $('l-hoja').hidden = hojas.length < 2;
      proponer();
      $('columnas').hidden = false; $('t-columnas').focus();
    } catch (e) { fallo(e.message); }
    $('archivo').value = '';
  }

  const CAMPOS = ['comprador', 'valor', 'fecha', 'producto'];
  function proponer() {
    const h = hojas[$('c-hoja').value], c = adivinar(h.encabezado, h.filas);
    for (const k of CAMPOS) {
      const obligatoria = k === 'comprador' || k === 'valor';
      $(`c-${k}`).innerHTML = `<option value="">${obligatoria ? 'Elige una columna' : 'No tengo'}</option>` + h.encabezado.map((t, i) => `<option value="${i}">${texto(t)}</option>`).join('');
      $(`c-${k}`).value = c[k] ?? '';
    }
    $('c-formato').value = 'auto';
    $('leido').textContent = `${nombreArchivo}: ${num(h.filas.length, 0)} filas. Las columnas ya están propuestas; corrige las que no correspondan.`;
    vistaPrevia();
  }
  function vistaPrevia() {
    const h = hojas[$('c-hoja').value], usadas = new Set(CAMPOS.map((k) => $(`c-${k}`).value).filter(Boolean).map(Number));
    const celda = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? '');
    const clase = (i) => (usadas.has(i) ? ' class="usada"' : '');
    $('vista').innerHTML = `<thead><tr>${h.encabezado.map((t, i) => `<th scope="col"${clase(i)}>${texto(t)}</th>`).join('')}</tr></thead><tbody>${h.filas.slice(0, 5).map((f) => `<tr>${h.encabezado.map((_, i) => `<td${clase(i)}>${texto(celda(f[i]))}</td>`).join('')}</tr>`).join('')}</tbody>`;
  }

  function analizar() {
    fallo();
    const h = hojas[$('c-hoja').value], col = Object.fromEntries(CAMPOS.map((k) => [k, $(`c-${k}`).value === '' ? null : Number($(`c-${k}`).value)]));
    const elegidas = Object.values(col).filter((v) => v != null);
    if (new Set(elegidas).size < elegidas.length) return fallo('Elegiste la misma columna dos veces. Cada una debe ser distinta.');
    let r;
    try { r = construir(h.filas, col, $('c-formato').value); } catch (e) { return fallo(e.message); }
    datos.ambitos[PROPIOS] = r.ambito;
    estado.propio = { nombre: nombreArchivo, hasta: r.hasta, desde: r.desde, ventana: r.ventana, conProducto: col.producto != null };
    estado.frecuente = Math.max(1, Math.ceil(r.ventana * 0.75)); // la misma regla de 9 de cada 12
    const i = r.informe, n = (v, uno, varios) => `${num(v, 0)} ${v === 1 ? uno : varios}`;
    $('informe').innerHTML = [
      `Se usaron ${num(i.usadas, 0)} de ${n(i.leidas, 'fila', 'filas')}.`,
      i.conTexto && `Números leídos como ${i.formato === 'coma' ? '1.234,56' : '1,234.56'}.${i.dudoso ? ' No era seguro: si los valores no cuadran, abre de nuevo "Analizar mis datos" y elige el formato.' : ''}`,
      i.unidos && `${n(i.unidos, 'comprador estaba escrito', 'compradores estaban escritos')} de varias formas. Se unieron.`,
      i.sinValor && `${n(i.sinValor, 'fila quedó fuera: no tiene', 'filas quedaron fuera: no tienen')} un valor válido, o es cero.`,
      i.sinComprador && `${n(i.sinComprador, 'fila quedó fuera: no tiene comprador o es un total', 'filas quedaron fuera: no tienen comprador o son totales')}.`,
      i.sinFecha && `${n(i.sinFecha, 'fila quedó fuera: la fecha no se entiende', 'filas quedaron fuera: la fecha no se entiende')}.`,
      i.negativas && `${n(i.negativas, 'fila negativa quedó fuera', 'filas negativas quedaron fuera')}. Pueden ser devoluciones: réstalas de la venta original si las necesitas.`,
      i.repetidas && `Hay ${n(i.repetidas, 'fila idéntica a otra', 'filas idénticas a otras')}. Se contaron. Si son un error, bórralas del archivo.`,
    ].filter(Boolean).map((t) => `<li>${t}</li>`).join('');
    $('volver').hidden = false; abrir(false);
    cambiarAmbito(PROPIOS);
    scrollTo({ top: 0 }); $('titular').tabIndex = -1; $('titular').focus();
  }

  $('abrir-subir').addEventListener('click', () => abrir($('subir').hidden));
  $('volver').addEventListener('click', () => { Object.assign(estado, { propio: null, frecuente: 9 }); delete datos.ambitos[PROPIOS]; $('volver').hidden = true; cambiarAmbito('Nariño'); $('abrir-subir').focus(); });
  $('archivo').addEventListener('change', (e) => { if (e.target.files[0]) leerArchivo(e.target.files[0]); });
  $('probar').addEventListener('click', async () => {
    try { const r = await fetch('ejemplo-ventas.csv'); if (!r.ok) throw 0; await leerArchivo(new File([await r.blob()], 'ejemplo-ventas.csv')); } catch { fallo('No fue posible cargar el ejemplo. Intenta de nuevo.'); }
  });
  for (const t of ['dragover', 'dragleave', 'drop']) $('zona').addEventListener(t, (e) => {
    e.preventDefault(); $('zona').classList.toggle('encima', t === 'dragover');
    if (t === 'drop' && e.dataTransfer.files[0]) leerArchivo(e.dataTransfer.files[0]);
  });
  $('c-hoja').addEventListener('change', proponer);
  for (const k of CAMPOS) $(`c-${k}`).addEventListener('change', vistaPrevia);
  $('columnas').addEventListener('submit', (e) => { e.preventDefault(); analizar(); });
  $('descargar').addEventListener('click', () => {
    const c = (v) => { const t = String(v); return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; }; // evita que Excel ejecute un nombre como fórmula
    const r = resumir(PROPIOS, estado.producto), dec = (v, d) => v.toFixed(d).replace('.', ',');
    const filas = [['Comprador', 'Valor', 'Participación %', 'Meses con compra'], ...r.lista.map((p) => [c(p.nombre), dec(p.valor, 2), dec(p.parte * 100, 2), estado.propio.hasta ? p.meses : ''])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + filas.map((f) => f.join(';')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'resumen-compradores.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  let antes = innerWidth <= 480;
  addEventListener('resize', () => { if ((innerWidth <= 480) !== antes) { antes = !antes; pintar(); } });

  const ecuador = resumir('Nariño').lista.find((p) => p.nombre === 'Ecuador');
  $('frontera').textContent = `Por la aduana de Ipiales salieron ${dinero(datos.ipiales)}, pero solo el ${pct(datos.ipiales_narino / datos.ipiales)} se produjo en Nariño. `
    + `Ecuador compra ${ecuador ? `el ${pct(ecuador.parte)}` : 'muy poco'} de lo que produce el departamento. Un cierre de frontera golpearía más al transporte y a las agencias de aduana que al café.`;
  $('tablero').hidden = false;
  cambiarAmbito(estado.ambito);
})();
