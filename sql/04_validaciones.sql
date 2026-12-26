-- Cada fila es una comprobación. Si alguna falla, el proceso se detiene y no publica nada.
SELECT 'Meses consecutivos, sin huecos' AS prueba,
       count(*) = date_diff('month', min(fecha), max(fecha)) + 1 AS ok,
       count(*) || ' meses, hasta ' || strftime(max(fecha), '%Y-%m') AS detalle
FROM dim_fecha
UNION ALL
SELECT 'El modelo conserva el total de los archivos limpios',
       abs((SELECT sum(fob_usd) FROM hechos) - (SELECT sum(fob_usd) FROM limpio)) < 1,
       'US$' || round((SELECT sum(fob_usd) FROM hechos) / 1e9, 1) || ' mil millones'
UNION ALL
SELECT 'Códigos de país desconocidos por debajo de 0,1 % cada año', max(s) < 0.001,
       'máximo ' || round(max(s) * 100, 4) || ' %'
FROM (SELECT coalesce(sum(fob_usd) FILTER (WHERE pais_id = 'XXX'), 0) / sum(fob_usd) AS s
      FROM hechos GROUP BY year(fecha))
UNION ALL
SELECT 'Todos los departamentos existen en la tabla de referencia', count(*) = 0, count(*) || ' códigos desconocidos'
FROM (SELECT DISTINCT departamento_id FROM hechos
      WHERE departamento_id NOT IN (SELECT departamento_id FROM dim_departamento))
UNION ALL
SELECT 'Valores presentes y no negativos', count(*) = 0, count(*) || ' filas con problema'
FROM hechos WHERE fob_usd IS NULL OR isnan(fob_usd) OR fob_usd < 0 OR kilos < 0
UNION ALL
SELECT 'Las participaciones suman 100 % en cada corte', max(abs(t - 1)) < 1e-9, 'diferencia máxima ' || max(abs(t - 1))
FROM (SELECT sum(participacion) AS t FROM participaciones GROUP BY corte, ambito);
