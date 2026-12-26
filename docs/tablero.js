// Tablero. Muestra datos-tablero.json (lo genera `python -m pipeline`) o un archivo del usuario.
// Los cálculos están en analisis.js; aquí solo se dibuja.
import { LIMITE, adivinar, concentracion, construir, leerCSV, nivel, resumir as medir, separar } from './analisis.js';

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
    const ambito = datos.ambitos[estado.ambito], conProducto = !propio || propio.conProducto;
    $('l-ambito').hidden = !!propio; $('l-producto').hidden = !conProducto;
    document.querySelector('.filtros').hidden = !!propio && !conProducto;
    $('solo-dane').hidden = !!propio; $('proceso').hidden = !!propio; $('limpieza').hidden = !propio;
    $('ir-proceso').hidden = !!propio; $('fuente').textContent = propio ? 'Tu archivo se analizó en este equipo. No se envió ni se guardó.' : 'Fuente: DANE, microdatos de exportaciones.';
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
  const COLORES = ['--p1', '--p2', '--p3'];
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
    const series = orden.map((k, i) => [k, p[k], `var(${COLORES[i]})`]);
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
    s += `<line x1="${izq}" x2="${W - der}" y1="${y(LIMITE)}" y2="${y(LIMITE)}" stroke="var(--aveces)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    const linea = (d, color, grosor) => {
      let trazo = '', abierto = false;
      d.forEach((v, i) => { if (v == null) { abierto = false; return; } trazo += `${abierto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; abierto = true; });
      return `<path d="${trazo}" fill="none" stroke="${color}" stroke-width="${grosor}"/>`;
    };
    if (!esPais) s += linea(pais, 'var(--resto)', 2);
    s += linea(propio, 'var(--acento)', 2.5);
    let y1 = y(propio.at(-1) ?? 0), y2 = y(pais.at(-1));
    if (!esPais && Math.abs(y1 - y2) < 18) { const m = (y1 + y2) / 2, signo = y1 <= y2 ? 1 : -1; y1 = m - 9 * signo; y2 = m + 9 * signo; }
    const corto = estado.ambito.length > 11 ? 'Selección' : estado.ambito;
    s += `<text class="nombre" x="${W - der + 8}" y="${y1 + 4}">${texto(corto)}</text>`;
    if (!esPais) s += `<text x="${W - der + 8}" y="${y2 + 4}">Colombia</text>`;
    s += '<line id="guia" stroke="var(--claro)" y1="0" y2="300" visibility="hidden"/>';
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
    $('comparacion').innerHTML = `<table><tbody>${comparables.map((d) => `<tr class="${d.nombre === estado.ambito ? 'actual' : ''}"><th scope="row" style="text-align:left"><button type="button">${texto(d.nombre)}</button></th><td class="celda" aria-hidden="true"><span class="barra" style="width:${d.hhi / comparables[0].hhi * 100}%;height:.8rem;background:${d.nombre === estado.ambito ? 'var(--acento)' : 'var(--resto)'}"></span></td><td>${num(d.hhi, 3)}</td></tr>`).join('')}</tbody></table>`;
    $('comparacion').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { cambiarAmbito(b.textContent); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('ambito').focus({ preventScroll: true }); }));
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
  addEventListener('resize', () => { if ((innerWidth <= 480) !== antes) { antes = !antes; if (!$('a-anios').hidden) pintarAnios(); } });

  const ecuador = resumir('Nariño').lista.find((p) => p.nombre === 'Ecuador');
  $('frontera').textContent = `Por la aduana de Ipiales salieron ${dinero(datos.ipiales)}, pero solo el ${pct(datos.ipiales_narino / datos.ipiales)} se produjo en Nariño. `
    + `Ecuador compra ${ecuador ? `el ${pct(ecuador.parte)}` : 'muy poco'} de lo que produce el departamento. Un cierre de frontera golpearía más al transporte y a las agencias de aduana que al café.`;
  $('tablero').hidden = false;
  cambiarAmbito(estado.ambito);
})();
