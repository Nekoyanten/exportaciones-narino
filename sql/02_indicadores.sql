-- INDICADORES DE CONCENTRACIÓN, con ventana móvil de 12 meses.
-- ¿Por qué 12 meses? El café y la palma son estacionales: comparar un mes suelto
-- mediría la cosecha o el barco del mes, no la dependencia.
-- ¿Por qué se excluyen las zonas francas? Están en Colombia: no son un comprador extranjero.

CREATE OR REPLACE VIEW ventas_mes AS
SELECT 'Nariño' AS ambito, fecha, pais_id, sum(fob_usd) AS fob
FROM hechos WHERE departamento_id = 52 AND pais_id <> 'XCF' GROUP BY ALL
UNION ALL
SELECT 'Colombia', fecha, pais_id, sum(fob_usd)
FROM hechos WHERE pais_id <> 'XCF' GROUP BY ALL;

-- Compras de cada país en los 12 meses que terminan en cada corte.
CREATE OR REPLACE TABLE destinos_12m AS
SELECT
    c.fecha AS corte,
    v.ambito,
    v.pais_id,
    sum(v.fob) AS fob_12m,
    count(*) FILTER (WHERE v.fob > 0) AS meses_con_compra
FROM dim_fecha c
JOIN ventas_mes v ON v.fecha BETWEEN c.fecha - INTERVAL 11 MONTH AND c.fecha
WHERE c.fecha >= (SELECT min(fecha) + INTERVAL 11 MONTH FROM dim_fecha)
GROUP BY ALL;

CREATE OR REPLACE TABLE participaciones AS
SELECT
    d.*,
    fob_12m / sum(fob_12m) OVER w                                  AS participacion,
    row_number() OVER (PARTITION BY corte, ambito
                       ORDER BY fob_12m DESC, pais_id)             AS puesto
FROM destinos_12m d
WINDOW w AS (PARTITION BY corte, ambito);

-- HHI = suma de las participaciones al cuadrado. Va de casi 0 (muchos compradores) a 1 (uno solo).
-- 1/HHI = "compradores equivalentes": cuántos compradores iguales darían ese mismo riesgo.
CREATE OR REPLACE TABLE indicadores AS
SELECT
    corte,
    ambito,
    sum(fob_12m)                                              AS fob_12m,
    count(*)                                                  AS destinos,
    sum(participacion * participacion)                        AS hhi,
    1 / sum(participacion * participacion)                    AS compradores_equivalentes,
    max(participacion)                                        AS cr1,
    sum(participacion) FILTER (WHERE puesto <= 3)             AS cr3,
    sum(participacion) FILTER (WHERE puesto <= 5)             AS cr5,
    max(pais_id) FILTER (WHERE puesto = 1)                    AS pais_principal,
    -- Ventas a países que compraron en al menos 9 de los 12 meses.
    coalesce(sum(participacion) FILTER (WHERE meses_con_compra >= 9), 0) AS ventas_frecuentes,
    CASE WHEN sum(participacion * participacion) > 0.18 THEN 'Alta'
         WHEN sum(participacion * participacion) >= 0.10 THEN 'Moderada'
         ELSE 'Baja' END                                      AS nivel
FROM participaciones
GROUP BY corte, ambito
ORDER BY ambito, corte;
