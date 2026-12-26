"""Genera el libro de Excel: resumen, cálculo del riesgo con fórmulas y simulador."""
import pandas as pd
import xlsxwriter

from . import config

VERDE, TINTA, SUAVE, ENTRADA = "#008573", "#16302E", "#E6F2F0", "#FFF4CC"


def crear(con, h, conciliacion=None, ruta=None):
    ruta = ruta or config.EXCEL
    ruta.parent.mkdir(parents=True, exist_ok=True)
    libro = xlsxwriter.Workbook(str(ruta))
    base = {"font_name": "Calibri", "font_size": 11, "font_color": TINTA}
    f = lambda **k: libro.add_format({**base, **k})
    titulo = f(bold=True, font_size=18, font_color=VERDE)
    nota = f(font_color="#5B6F6C", text_wrap=True, valign="top")
    lectura_fmt = f(font_color="#5B6F6C", text_wrap=True, valign="top", indent=1)
    centro = f(align="center")
    cab = f(bold=True, bg_color=VERDE, font_color="#FFFFFF", text_wrap=True, valign="vcenter", align="center", border=1, border_color="#FFFFFF")
    texto, pct, usd = f(), f(num_format="0.0%"), f(num_format="#,##0")
    mill, idx, dec = f(num_format="#,##0.0"), f(num_format="0.000"), f(num_format="0.0")
    fuerte = f(bold=True, bg_color=SUAVE)
    fuerte_pct, fuerte_idx = f(bold=True, bg_color=SUAVE, num_format="0.0%"), f(bold=True, bg_color=SUAVE, num_format="0.000")
    fuerte_dec, fuerte_mill = f(bold=True, bg_color=SUAVE, num_format="0.0"), f(bold=True, bg_color=SUAVE, num_format="#,##0.0")
    entrada = f(bg_color=ENTRADA, num_format="0%", border=1, border_color="#C9A400")

    n, c = h["narino"], h["colombia"]
    corte = h["hasta"].strftime("%m/%Y")
    compra = con.execute("""SELECT puesto, pais, fob_12m, meses_con_compra, tipo_comprador, peor_caida
                            FROM compradores_narino ORDER BY puesto""").df()
    total = compra["fob_12m"].sum()
    parte = compra["fob_12m"] / total
    primera, ultima = 6, 5 + len(compra)              # filas de Excel de la lista de compradores
    rango = lambda col: f"Compradores!${col}${primera}:${col}${ultima}"

    def hoja(nombre, encabezado, explicacion, anchos):
        s = libro.add_worksheet(nombre)
        s.hide_gridlines(2)
        for i, ancho in enumerate(anchos):
            s.set_column(i, i, ancho)
        s.write(0, 0, encabezado, titulo)
        s.merge_range(1, 0, 2, len(anchos) - 1, explicacion, nota)
        return s

    # --- 1. Resumen -------------------------------------------------------------
    s = hoja("Resumen", "¿Qué tan riesgoso es depender de pocos compradores?",
             f"Exportaciones de los últimos 12 meses al corte {corte}. Valor FOB en dólares, cifras provisionales "
             "del DANE, sin zonas francas. Las celdas de Nariño se calculan desde la hoja Compradores.", [42, 18, 18, 58])
    for j, t in enumerate(["Indicador", "Nariño", "Colombia", "Cómo se lee"]):
        s.write(4, j, t, cab)
    p = rango
    filas = [
        ("Exportaciones (millones de US$)", f"=SUM({p('C')})/1000000", n["fob_12m"] / 1e6, c["fob_12m"] / 1e6, mill, "Tamaño del negocio en 12 meses."),
        ("Participación del principal destino", f"=MAX({p('D')})", n["cr1"], c["cr1"], pct, f"Nariño: {n['pais']}. Colombia: {c['pais']}."),
        ("Participación de los tres primeros", "=SUM(Compradores!$D$6:$D$8)", n["cr3"], c["cr3"], pct, "Si pasa de la mitad, tres decisiones ajenas mueven el negocio."),
        ("HHI (0 a 1)", f"=SUMPRODUCT({p('D')},{p('D')})", n["hhi"], c["hhi"], idx, "Más de 0,18: concentración alta. De 0,10 a 0,18: moderada."),
        ("Compradores equivalentes", "=1/B9", n["compradores_equivalentes"], c["compradores_equivalentes"], dec, "Aunque haya muchos países, el riesgo es como tener solo estos."),
        ("Ventas a compradores frecuentes", f"=SUMIF({p('E')},\">=9\",{p('D')})", n["ventas_frecuentes"], c["ventas_frecuentes"], pct, "Países que compraron en al menos 9 de los 12 meses."),
    ]
    for i, (t, formula, vn, vc, fmt, lectura) in enumerate(filas, start=5):
        s.write(i, 0, t, texto); s.write_formula(i, 1, formula, fmt, vn); s.write(i, 2, vc, fmt); s.write(i, 3, lectura, lectura_fmt)

    # --- 2. Compradores ---------------------------------------------------------
    s = hoja("Compradores", "Compradores de Nariño y cálculo del HHI",
             "Cada participación se eleva al cuadrado y se suma: eso es el HHI. Los compradores grandes pesan mucho más "
             "que los pequeños, por eso mide dependencia mejor que contar países.", [9, 30, 18, 15, 13, 16, 18])
    for j, t in enumerate(["Puesto", "País", "FOB 12 meses (US$)", "Participación", "Meses con compra", "Tipo", "Participación al cuadrado"]):
        s.write(4, j, t, cab)
    for i, r in enumerate(compra.itertuples(), start=5):
        s.write(i, 0, r.puesto, centro); s.write(i, 1, r.pais, texto); s.write(i, 2, r.fob_12m, usd)
        s.write_formula(i, 3, f"=C{i+1}/SUM($C${primera}:$C${ultima})", pct, parte[i - 5])
        s.write(i, 4, r.meses_con_compra, centro); s.write(i, 5, r.tipo_comprador, texto)
        s.write_formula(i, 6, f"=D{i+1}^2", f(num_format="0.00000"), parte[i - 5] ** 2)
    for col in (0, 4, 5):
        s.write_blank(ultima, col, None, fuerte)
    s.write(ultima, 1, "Total / HHI", fuerte)
    s.write_formula(ultima, 2, f"=SUM(C{primera}:C{ultima})", f(bold=True, bg_color=SUAVE, num_format="#,##0"), total)
    s.write_formula(ultima, 3, f"=SUM(D{primera}:D{ultima})", fuerte_pct, 1)
    s.write_formula(ultima, 6, f"=SUM(G{primera}:G{ultima})", fuerte_idx, n["hhi"])
    s.freeze_panes(5, 2)

    # --- 3. Simulador -----------------------------------------------------------
    s = hoja("Simulador", "¿Y si un comprador deja de comprar?",
             "Cambia las celdas amarillas: 100% es perder todo ese destino. Viene cargado con la peor caída que "
             "ya tuvo Estados Unidos en un año. Supone que lo perdido no se vende en otra parte.", [42, 18, 15, 17, 18, 18])
    for j, t in enumerate(["País", "Ventas hoy (US$)", "Peor caída vista", "Caída supuesta", "Venta perdida (US$)", "Venta que queda (US$)"]):
        s.write(4, j, t, cab)
    k = min(10, len(compra))
    supuesta = [0.0] * k
    for i in range(k):
        if compra.pais[i] == "Estados Unidos" and pd.notna(compra.peor_caida[i]):
            supuesta[i] = round(-float(compra.peor_caida[i]), 2)
    for i in range(k):
        fila, venta = i + 6, compra.fob_12m[i]
        s.write_formula(i + 5, 0, f"=Compradores!B{primera+i}", texto, compra.pais[i])
        s.write_formula(i + 5, 1, f"=Compradores!C{primera+i}", usd, venta)
        if pd.notna(compra.peor_caida[i]):
            s.write(i + 5, 2, compra.peor_caida[i], pct)
        else:
            s.write(i + 5, 2, "sin historia", f(align="right"))
        s.write(i + 5, 3, supuesta[i], entrada)
        s.write_formula(i + 5, 4, f"=B{fila}*D{fila}", usd, venta * supuesta[i])
        s.write_formula(i + 5, 5, f"=B{fila}-E{fila}", usd, venta * (1 - supuesta[i]))
    s.data_validation(5, 3, 4 + k, 3, {"validate": "decimal", "criteria": "between", "minimum": 0, "maximum": 1,
                                       "error_title": "Valor no válido", "error_message": "Escribe un valor entre 0% y 100%."})
    resto = compra.fob_12m[k:].sum()
    r0 = 5 + k
    s.write(r0, 0, "Demás países", texto)
    s.write_formula(r0, 1, f"=SUM(Compradores!C{primera+k}:C{ultima})" if k < len(compra) else "=0", usd, resto)
    s.write_formula(r0, 4, "=0", usd, 0); s.write_formula(r0, 5, f"=B{r0+1}", usd, resto)
    queda = pd.concat([compra.fob_12m[:k] * [1 - x for x in supuesta], compra.fob_12m[k:]])
    a, b = 6, r0                                      # filas de Excel de los países simulados
    cola = f"+SUMPRODUCT(Compradores!C{primera+k}:C{ultima},Compradores!C{primera+k}:C{ultima})" if k < len(compra) else ""
    r = r0 + 2
    for j, (t, formula, valor, fmt) in enumerate([
        ("Ventas que se pierden (millones de US$)", f"=SUM(E{a}:E{b})/1000000", (total - queda.sum()) / 1e6, fuerte_mill),
        ("Caída del total exportado", f"=SUM(E{a}:E{b})/SUM(B{a}:B{r0+1})", 1 - queda.sum() / total, fuerte_pct),
        ("HHI después del golpe", f"=(SUMPRODUCT(F{a}:F{b},F{a}:F{b}){cola})/SUM(F{a}:F{r0+1})^2", ((queda / queda.sum()) ** 2).sum(), fuerte_idx),
    ]):
        s.write(r + j, 0, t, fuerte); s.write_formula(r + j, 1, formula, fmt, valor)
    s.merge_range(r + 4, 0, r + 6, 5, "Cuidado: el HHI puede bajar cuando se pierde al comprador más grande, porque los que "
                  "quedan pesan parecido. Eso no es una mejora: se vende menos. El HHI siempre se lee junto con el valor exportado.", nota)

    # --- 4. Evolución -----------------------------------------------------------
    s = hoja("Evolucion", "Concentración por destino en el tiempo",
             "Cada fila resume los 12 meses que terminan en esa fecha.", [12, 14, 14, 18, 18, 18])
    evo = con.execute("""SELECT n.corte, n.hhi AS n, c.hhi AS c, n.fob_12m/1e6 AS fob, n.cr1, n.ventas_frecuentes
        FROM indicadores n JOIN indicadores c USING (corte)
        WHERE n.ambito = 'Nariño' AND c.ambito = 'Colombia' ORDER BY corte""").fetchall()
    for j, t in enumerate(["Corte", "HHI Nariño", "HHI Colombia", "FOB Nariño (mill. US$)", "Principal destino", "Compradores frecuentes"]):
        s.write(4, j, t, cab)
    mes = f(num_format="mm/yyyy", align="left")
    for i, fila in enumerate(evo, start=5):
        s.write_datetime(i, 0, pd.Timestamp(fila[0]).to_pydatetime(), mes)
        for j, fmt in enumerate([idx, idx, mill, pct, pct], start=1):
            s.write(i, j, fila[j], fmt)
    s.freeze_panes(5, 1)
    g = libro.add_chart({"type": "line"})
    for col, nombre, color in ((1, "Nariño", VERDE), (2, "Colombia", "#8A9A98")):
        g.add_series({"name": nombre, "categories": ["Evolucion", 5, 0, 4 + len(evo), 0],
                      "values": ["Evolucion", 5, col, 4 + len(evo), col], "line": {"color": color, "width": 2.25}})
    g.set_title({"name": "HHI por destino, 12 meses móviles", "name_font": {"size": 12, "color": TINTA}})
    g.set_x_axis({"date_axis": True, "num_format": "yyyy", "major_unit": 2, "major_unit_type": "years"})
    g.set_y_axis({"min": 0, "num_format": "0.0", "major_gridlines": {"visible": True, "line": {"color": "#E3EAE9"}}})
    g.set_legend({"position": "top"}); g.set_size({"width": 720, "height": 380})
    s.insert_chart("H5", g)

    # --- 5. Conciliación y diccionario -------------------------------------------
    s = hoja("Conciliacion", "¿Los datos cuadran con el DANE?",
             "Comparación de los microdatos procesados con el anexo del boletín oficial, en miles de dólares FOB.", [28, 16, 22, 22, 14])
    for j, t in enumerate(["Concepto", "Periodo", "Boletín DANE", "Este proyecto", "Diferencia"]):
        s.write(4, j, t, cab)
    if conciliacion is None:
        s.write(5, 0, "No fue posible comparar en esta actualización.", texto)
    else:
        for i, fila in enumerate(conciliacion.itertuples(index=False), start=5):
            s.write(i, 0, fila[0], texto); s.write(i, 1, fila[1], texto)
            s.write(i, 2, fila[2], usd); s.write(i, 3, fila[3], usd)
            s.write_formula(i, 4, f"=D{i+1}/C{i+1}-1", f(num_format="0.000%"), fila[4])
    s = hoja("Diccionario", "Qué significa cada término", "Para leer el libro sin conocimientos técnicos.", [38, 95])
    for i, (t, d) in enumerate([
        ("FOB", "Valor de la mercancía puesta en el puerto o frontera de salida, sin flete ni seguro internacional."),
        ("Origen", "Departamento donde se cultivó, elaboró o tuvo la última fase del proceso productivo."),
        ("Comprador", "En este libro es el país de destino. El DANE ya no publica la empresa exportadora y nunca publicó la empresa que compra."),
        ("HHI", "Índice Herfindahl-Hirschman: suma de las participaciones al cuadrado. 1 es un solo comprador; cerca de 0, muchos y pequeños."),
        ("Compradores equivalentes", "1 dividido entre el HHI."),
        ("Frecuente / Intermitente / Ocasional", "Compró en 9 o más, entre 4 y 8, o en menos de 4 de los últimos 12 meses."),
        ("Peor caída vista", "Mayor baja entre un periodo de 12 meses y el siguiente cuando el país pesaba 5 % o más de las ventas."),
        ("Zona franca", "Está dentro de Colombia. Se excluye de la concentración porque oculta el destino final."),
    ], start=4):
        s.write(i, 0, t, f(bold=True, valign="top")); s.write(i, 1, d, nota)

    libro.close()
    return ruta
