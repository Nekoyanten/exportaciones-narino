"""Paso 5. Escribe las tablas que leen Power BI y Excel, y el resumen de resultados."""
from . import config

TABLAS = {
    "dim_fecha": "SELECT * FROM dim_fecha ORDER BY fecha",
    "dim_pais": "SELECT * FROM dim_pais WHERE pais_id IN (SELECT pais_id FROM hechos) ORDER BY pais_id",
    "dim_departamento": "SELECT * FROM dim_departamento ORDER BY departamento_id",
    "dim_producto": "SELECT * FROM dim_producto ORDER BY producto_id",
    "indicadores": """SELECT corte, ambito, round(fob_12m, 2) AS fob_12m, destinos, round(hhi, 6) AS hhi,
        round(compradores_equivalentes, 4) AS compradores_equivalentes, round(cr1, 6) AS cr1,
        round(cr3, 6) AS cr3, round(cr5, 6) AS cr5, pais AS pais_principal,
        round(ventas_frecuentes, 6) AS ventas_frecuentes, nivel
        FROM indicadores JOIN dim_pais ON pais_id = pais_principal ORDER BY ambito, corte""",
    "compradores_narino": """SELECT puesto, pais_id, pais, round(fob_12m, 2) AS fob_12m,
        round(participacion, 6) AS participacion, meses_con_compra, tipo_comprador,
        round(peor_caida, 6) AS peor_caida, round(impacto_si_se_repite, 6) AS impacto_si_se_repite
        FROM compradores_narino ORDER BY puesto""",
    "sensibilidad": """SELECT orden, caso, round(fob_usd, 2) AS fob_usd, round(hhi, 6) AS hhi,
        round(cr1, 6) AS cr1, coalesce(pais, principal) AS principal
        FROM sensibilidad LEFT JOIN dim_pais ON pais_id = principal ORDER BY orden""",
    "comparacion_departamentos": """SELECT puesto, departamento, round(fob_12m, 2) AS fob_12m,
        round(hhi, 6) AS hhi, round(cr1, 6) AS cr1, principal
        FROM comparacion_departamentos ORDER BY puesto""",
    # Lo que sale por cada aduana: solo Nariño (todas las aduanas) e Ipiales (todos los orígenes).
    "hechos_aduana": """SELECT fecha, aduana, departamento_id, pais_id, producto_id,
        round(sum(fob_usd), 2) AS fob_usd FROM hechos JOIN dim_aduana USING (aduana_id)
        WHERE departamento_id = 52 OR aduana_id = 37 GROUP BY ALL ORDER BY ALL""",
}
HECHOS = """SELECT fecha, departamento_id, pais_id, producto_id,
    round(sum(fob_usd))::BIGINT AS fob_usd, round(sum(kilos))::BIGINT AS kilos,
    sum(registros)::INT AS registros FROM hechos GROUP BY ALL ORDER BY ALL"""


def escribir_tablas(con, conciliacion=None, salida=None):
    salida = salida or config.SALIDA
    salida.mkdir(parents=True, exist_ok=True)
    for nombre, consulta in TABLAS.items():
        con.execute(f"COPY ({consulta}) TO '{salida / nombre}.csv' (HEADER)")
    # La tabla grande va comprimida: 397 mil filas en unos pocos MB.
    con.execute(f"COPY ({HECHOS}) TO '{salida / 'hechos_exportaciones'}.csv.gz' (HEADER, COMPRESSION gzip)")
    if conciliacion is not None:
        conciliacion.round({"oficial_miles_usd": 2, "proyecto_miles_usd": 2, "diferencia": 8}).to_csv(
            salida / "conciliacion.csv", index=False)


def num(x, d=1):
    """Número con formato colombiano: 1.234,5"""
    return f"{x:,.{d}f}".replace(",", "_").replace(".", ",").replace("_", ".")


def hallazgos(con):
    """Cifras del último corte que usan el resumen, las gráficas y el Excel."""
    uno = lambda q: con.execute(q).fetchone()
    h = {}
    h["hasta"] = uno("SELECT hasta FROM corte")[0]
    columnas = "fob_12m, hhi, compradores_equivalentes, cr1, cr3, cr5, ventas_frecuentes, nivel, pais, destinos"
    for clave, ambito in (("narino", "Nariño"), ("colombia", "Colombia")):
        fila = uno(f"""SELECT {columnas} FROM indicadores JOIN dim_pais ON pais_id = pais_principal
                       WHERE ambito = '{ambito}' AND corte = (SELECT hasta FROM corte)""")
        h[clave] = dict(zip(columnas.split(", "), fila))
        h[clave]["fob_previo"] = uno(f"""SELECT fob_12m FROM indicadores, corte
            WHERE ambito = '{ambito}' AND indicadores.corte = hasta - INTERVAL 12 MONTH""")[0]
    h["productos"] = con.execute("""
        SELECT producto, coalesce(sum(fob_usd) FILTER (fecha >= desde), 0) AS actual,
               coalesce(sum(fob_usd) FILTER (fecha < desde), 0) AS previo
        FROM hechos JOIN dim_producto USING (producto_id), corte
        WHERE departamento_id = 52 AND pais_id <> 'XCF' AND fecha >= desde - INTERVAL 12 MONTH
        GROUP BY producto ORDER BY actual DESC""").fetchall()
    h["ipiales"] = uno("""
        SELECT sum(fob_usd) FILTER (aduana_id = 37),
               sum(fob_usd) FILTER (aduana_id = 37 AND departamento_id = 52)
        FROM hechos, corte WHERE fecha >= desde""")
    h["ecuador"] = uno("""SELECT sum(fob_usd) FROM hechos, corte
        WHERE fecha >= desde AND departamento_id = 52 AND pais_id = 'ECU'""")[0]
    return h


def escribir_resumen(con, h, ruta=None):
    n, c = h["narino"], h["colombia"]
    corte = h["hasta"].strftime("%m/%Y")
    total = n["fob_12m"]
    lineas = [
        f"# Resultados al corte {corte}", "",
        "_Este archivo lo escribe el proceso en cada actualización. Cifras provisionales del DANE, "
        "valor FOB, últimos 12 meses, sin zonas francas._", "",
        "| Indicador | Nariño | Colombia |", "|---|---:|---:|",
        f"| Exportaciones (millones US$) | {num(n['fob_12m']/1e6)} | {num(c['fob_12m']/1e6)} |",
        f"| Cambio frente a los 12 meses anteriores | {num((n['fob_12m']/n['fob_previo']-1)*100)} % | {num((c['fob_12m']/c['fob_previo']-1)*100)} % |",
        f"| Principal destino | {n['pais']} ({num(n['cr1']*100)} %) | {c['pais']} ({num(c['cr1']*100)} %) |",
        f"| Tres primeros destinos | {num(n['cr3']*100)} % | {num(c['cr3']*100)} % |",
        f"| HHI por destino | {num(n['hhi'],3)} ({n['nivel'].lower()}) | {num(c['hhi'],3)} ({c['nivel'].lower()}) |",
        f"| Compradores equivalentes | {num(n['compradores_equivalentes'])} | {num(c['compradores_equivalentes'])} |",
        f"| Ventas a compradores frecuentes | {num(n['ventas_frecuentes']*100)} % | {num(c['ventas_frecuentes']*100)} % |",
        "", "## Principales compradores de Nariño", "",
        "| País | Millones US$ | Participación | Meses con compra | Tipo |", "|---|---:|---:|---:|---|",
    ]
    for p in con.execute("SELECT * FROM compradores_narino WHERE puesto <= 10 ORDER BY puesto").df().itertuples():
        lineas.append(f"| {p.pais} | {num(p.fob_12m/1e6)} | {num(p.participacion*100)} % | {p.meses_con_compra} de 12 | {p.tipo_comprador} |")
    lineas += ["", "## Qué vende Nariño", "", "| Producto | Millones US$ | Participación | 12 meses anteriores |", "|---|---:|---:|---:|"]
    for producto, actual, previo in [p for p in h["productos"] if p[1] > 0][:6]:
        lineas.append(f"| {producto} | {num(actual/1e6)} | {num(actual/total*100)} % | {num(previo/1e6)} |")
    paso, propio = h["ipiales"]
    lineas += ["", "## La frontera", "",
               f"Por la aduana de Ipiales salieron US${num(paso/1e6)} millones; solo US${num(propio/1e6)} millones "
               f"({num(propio/paso*100)} %) fueron de productos con origen en Nariño.", ""]
    (ruta or config.RESULTADOS).write_text("\n".join(lineas), encoding="utf-8")
