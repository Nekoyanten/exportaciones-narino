-- MODELO EN ESTRELLA: una tabla de hechos en el centro y dimensiones alrededor.
-- La tabla `limpio` la carga Python desde datos/anuales/*.parquet.

CREATE OR REPLACE TABLE dim_fecha AS
SELECT DISTINCT
    make_date(anio, mes, 1) AS fecha,
    anio,
    mes AS mes_num,
    ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][mes] AS mes_nombre,
    'T' || ceil(mes / 3.0)::INT AS trimestre
FROM limpio
ORDER BY fecha;

CREATE OR REPLACE TABLE dim_pais AS
SELECT pais_id, pais, bloque, pais_id = 'XCF' AS es_zona_franca
FROM ref_paises;

CREATE OR REPLACE TABLE dim_departamento AS SELECT * FROM ref_departamentos;
CREATE OR REPLACE TABLE dim_producto     AS SELECT * FROM ref_productos;
CREATE OR REPLACE TABLE dim_aduana       AS SELECT * FROM ref_aduanas;

-- Un mismo país tiene dos códigos según el año (Ecuador: 239 hasta 2024, 218 desde 2025).
-- Se unifica con la tabla oficial de correspondencia. No se usa la columna ISO del
-- archivo original porque hasta 2024 tiene errores (Panamá aparece como MNP).
CREATE OR REPLACE TABLE hechos AS
SELECT
    make_date(l.anio, l.mes, 1)       AS fecha,
    -- En 2011 el petróleo usa el código 1, que no es un departamento: va con "sin departamento".
    CASE WHEN l.departamento_id = 1 THEN 0 ELSE l.departamento_id END AS departamento_id,
    coalesce(c.pais_id, 'XXX')        AS pais_id,
    l.partida,
    coalesce(p.producto_id, 'OTRO')   AS producto_id,
    l.aduana_id,
    l.fob_usd,
    l.kilos,
    l.registros
FROM limpio l
LEFT JOIN ref_codigos_pais c
       ON c.codigo = l.pais_cod
      AND c.sistema = CASE WHEN l.anio >= 2025 THEN 'M49' ELSE 'ALADI' END
LEFT JOIN ref_productos p ON p.producto_id = l.partida;
