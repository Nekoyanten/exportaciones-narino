-- TRES PREGUNTAS SOBRE EL RESULTADO, siempre para los últimos 12 meses.

CREATE OR REPLACE VIEW corte AS SELECT max(fecha) AS hasta, max(fecha) - INTERVAL 11 MONTH AS desde FROM dim_fecha;

-- 1. ¿Quién compra y qué tan estable es? "peor_caida" es la mayor baja que ya tuvo ese país
--    entre un periodo de 12 meses y el anterior, contando solo cuando era un cliente
--    relevante (5 % o más de las ventas). Da un escenario con historia, no inventado.
CREATE OR REPLACE TABLE compradores_narino AS
WITH cambios AS (
    SELECT antes.pais_id,
           min(coalesce(despues.fob_12m, 0) / antes.fob_12m - 1) AS peor_caida
    FROM participaciones antes
    JOIN dim_fecha f ON f.fecha = antes.corte + INTERVAL 12 MONTH
    LEFT JOIN participaciones despues
           ON despues.pais_id = antes.pais_id AND despues.ambito = antes.ambito
          AND despues.corte = f.fecha
    WHERE antes.ambito = 'Nariño' AND antes.participacion >= 0.05
    GROUP BY antes.pais_id
    HAVING peor_caida < 0
)
SELECT p.puesto, p.pais_id, d.pais, p.fob_12m, p.participacion, p.meses_con_compra,
       CASE WHEN p.meses_con_compra >= 9 THEN 'Frecuente'
            WHEN p.meses_con_compra >= 4 THEN 'Intermitente'
            ELSE 'Ocasional' END AS tipo_comprador,
       c.peor_caida,                                   -- vacío: no hay historia para calcularla
       p.participacion * c.peor_caida AS impacto_si_se_repite
FROM participaciones p
JOIN dim_pais d USING (pais_id)
LEFT JOIN cambios c USING (pais_id)
WHERE p.ambito = 'Nariño' AND p.corte = (SELECT hasta FROM corte)
ORDER BY p.puesto;

-- 2. ¿El resultado depende de cómo lo mida? Se repite el HHI con otras definiciones.
CREATE OR REPLACE TABLE sensibilidad AS
WITH base AS (
    SELECT h.*, d.bloque, d.es_zona_franca, c.hasta
    FROM hechos h JOIN dim_pais d USING (pais_id), corte c
    WHERE h.departamento_id = 52 AND h.fecha BETWEEN c.desde AND c.hasta
),
casos AS (
    SELECT 1 AS orden, 'Medida base: país por país' AS caso, pais_id AS comprador, fob_usd FROM base WHERE NOT es_zona_franca
    UNION ALL
    SELECT 2, 'Unión Europea como un solo comprador', CASE WHEN bloque = 'Unión Europea' THEN 'UE' ELSE pais_id END, fob_usd FROM base WHERE NOT es_zona_franca
    UNION ALL
    SELECT 3, 'Sin el último mes', pais_id, fob_usd FROM base WHERE NOT es_zona_franca AND fecha < hasta
    UNION ALL
    SELECT 4, 'Solo café', pais_id, fob_usd FROM base WHERE NOT es_zona_franca AND producto_id = '0901'
    UNION ALL
    SELECT 5, 'Solo aceite de palma', pais_id, fob_usd FROM base WHERE NOT es_zona_franca AND producto_id = '1511'
    UNION ALL
    SELECT 6, 'Sin aceite de palma', pais_id, fob_usd FROM base WHERE NOT es_zona_franca AND producto_id <> '1511'
),
sumas AS (SELECT orden, caso, comprador, sum(fob_usd) AS fob FROM casos GROUP BY ALL),
partes AS (SELECT *, fob / sum(fob) OVER (PARTITION BY orden) AS s FROM sumas)
SELECT orden, caso, sum(fob) AS fob_usd, sum(s * s) AS hhi, max(s) AS cr1, arg_max(comprador, s) AS principal
FROM partes GROUP BY orden, caso ORDER BY orden;

-- 3. ¿Cómo queda Nariño frente a los demás departamentos?
--    Solo los que venden más de US$20 millones: con montos pequeños el HHI no dice nada.
CREATE OR REPLACE TABLE comparacion_departamentos AS
WITH sumas AS (
    SELECT h.departamento_id, h.pais_id, sum(h.fob_usd) AS fob
    FROM hechos h, corte c
    WHERE h.fecha BETWEEN c.desde AND c.hasta AND h.pais_id <> 'XCF' AND h.departamento_id <> 0
    GROUP BY ALL
),
partes AS (SELECT *, fob / sum(fob) OVER (PARTITION BY departamento_id) AS s FROM sumas)
SELECT d.departamento, sum(p.fob) AS fob_12m, sum(s * s) AS hhi, max(s) AS cr1,
       arg_max(pa.pais, s) AS principal, row_number() OVER (ORDER BY sum(s * s) DESC) AS puesto
FROM partes p JOIN dim_departamento d USING (departamento_id) JOIN dim_pais pa USING (pais_id)
GROUP BY d.departamento HAVING sum(p.fob) > 20e6
ORDER BY hhi DESC;
