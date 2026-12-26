"""Prepara los datos del tablero web (docs/index.html) en un solo archivo JSON.

Se guarda ya agregado: el navegador recibe unos cientos de KB y no las 397 mil filas.
"""
import json
from collections import defaultdict

from . import config

RUTA = config.RAIZ / "docs" / "datos-tablero.json"

# Colombia es la suma de todos; el código 0 ("sin departamento") no se muestra por separado.
AMBITOS = """
    SELECT 'Colombia' AS ambito, h.* FROM hechos h WHERE pais_id <> 'XCF'
    UNION ALL
    SELECT departamento, h.* FROM hechos h JOIN dim_departamento USING (departamento_id)
    WHERE pais_id <> 'XCF' AND departamento_id <> 0
"""


def armar(con):
    filas = lambda q: con.execute(q).fetchall()
    hasta = filas("SELECT hasta FROM corte")[0][0]
    con.execute(f"CREATE OR REPLACE TEMP TABLE por_ambito AS {AMBITOS}")
    datos = defaultdict(lambda: {"destinos": [], "hhi": [], "productos": {}})

    # Destinos de los últimos 12 meses por producto: [país, producto, dólares, meses en que compró].
    # Los productos fuera de los seis primeros de cada departamento van juntos.
    con.execute("""CREATE OR REPLACE TEMP TABLE principales AS
        SELECT ambito, producto_id FROM por_ambito, corte
        WHERE fecha >= desde AND producto_id <> 'OTRO' GROUP BY ambito, producto_id
        QUALIFY row_number() OVER (PARTITION BY ambito ORDER BY sum(fob_usd) DESC) <= 6""")
    con.execute("""CREATE OR REPLACE TEMP TABLE reducida AS
        SELECT a.ambito, a.fecha, a.pais_id, a.fob_usd,
               CASE WHEN p.producto_id IS NULL THEN 'Otros productos' ELSE d.producto END AS producto
        FROM por_ambito a
        LEFT JOIN principales p ON p.ambito = a.ambito AND p.producto_id = a.producto_id
        JOIN dim_producto d ON d.producto_id = a.producto_id""")
    for ambito, pais, producto, fob, meses in filas("""
            SELECT ambito, pais, producto, round(sum(fob_usd))::BIGINT,
                   sum(DISTINCT CASE WHEN fob_usd > 0 THEN 1 << month(fecha) ELSE 0 END)::BIGINT
            FROM reducida JOIN dim_pais USING (pais_id), corte
            WHERE fecha >= desde GROUP BY ALL HAVING sum(fob_usd) > 0 ORDER BY ALL"""):
        datos[ambito]["destinos"].append([pais, producto, fob, meses])

    # HHI y ventas de 12 meses móviles, un valor por mes.
    for ambito, _, hhi in filas("""
            WITH meses AS (SELECT ambito, fecha, pais_id, sum(fob_usd) AS f FROM por_ambito GROUP BY ALL),
            doce AS (SELECT c.fecha AS corte, ambito, pais_id, sum(f) AS f
                     FROM dim_fecha c JOIN meses m ON m.fecha BETWEEN c.fecha - INTERVAL 11 MONTH AND c.fecha
                     WHERE c.fecha >= (SELECT min(fecha) + INTERVAL 11 MONTH FROM dim_fecha) GROUP BY ALL),
            todo AS (SELECT ambito, corte FROM (SELECT DISTINCT ambito FROM meses),
                     (SELECT DISTINCT corte FROM doce))
            SELECT t.ambito, t.corte, round(sum(f * f) / nullif(sum(f), 0) ** 2, 4)
            FROM todo t LEFT JOIN doce d USING (ambito, corte) GROUP BY ALL ORDER BY 1, 2"""):
        datos[ambito]["hhi"].append(hhi)

    # Ventas por año y producto, en dólares.
    for ambito, producto, anio, fob in filas("""
            SELECT ambito, producto, year(fecha), round(sum(fob_usd))::BIGINT
            FROM reducida GROUP BY ALL ORDER BY ALL"""):
        datos[ambito]["productos"].setdefault(producto, {})[anio] = fob

    previo = dict(filas("""SELECT ambito, round(sum(fob_usd))::BIGINT FROM por_ambito, corte
        WHERE fecha < desde AND fecha >= desde - INTERVAL 12 MONTH GROUP BY ambito"""))
    for ambito, d in datos.items():
        d["previo"] = previo.get(ambito, 0)

    ipiales, propio = filas("""SELECT round(sum(fob_usd) FILTER (aduana_id = 37)),
        round(sum(fob_usd) FILTER (aduana_id = 37 AND departamento_id = 52))
        FROM hechos, corte WHERE fecha >= desde""")[0]
    return {"hasta": hasta.strftime("%Y-%m"), "ipiales": int(ipiales or 0), "ipiales_narino": int(propio or 0),
            "caidas": dict(filas("SELECT pais, round(peor_caida, 4) FROM compradores_narino WHERE peor_caida IS NOT NULL")),
            "ambitos": dict(datos)}


def escribir(con, ruta=None):
    texto = json.dumps(armar(con), ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    (ruta or RUTA).write_text(texto, encoding="utf-8")
