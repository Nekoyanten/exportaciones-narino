# Exportaciones de Nariño: a quién le vendemos y qué tan riesgoso es

Mide, con datos oficiales del DANE, qué exporta Nariño, quién lo compra y qué pasaría si un comprador grande deja de comprar. Además dice qué hacer: a qué comprador asegurar, a cuál cuidar y a cuáles venderles más.

**[Abrir el tablero](https://nekoyanten.github.io/exportaciones-narino/)** · También analiza tus propias ventas: sube un Excel o un CSV.

![Participación de los compradores de Nariño y concentración desde 2011](docs/capturas/portada.webp)

## La respuesta corta

Corte: octubre de 2026, últimos 12 meses.

- **Tres países compran el 64 %** de lo que exporta Nariño: Estados Unidos, India y Bélgica.
- **La concentración está en el límite.** El índice HHI es 0,177 y desde 0,18 se considera alta. El de Colombia es 0,108.
- **El promedio esconde dos negocios distintos.** El 86 % del café va a países que lo compran casi todos los meses. La palma lleva cinco años cambiando de comprador principal.
- **La palma hace ver a Nariño más diversificado de lo que es.** Sin ella, el HHI sube a 0,277.
- **La frontera engaña.** Por Ipiales salieron US$997 millones, pero solo el 0,3 % se produjo en Nariño. Ecuador compra apenas el 2,7 % de lo que produce el departamento.

Las cifras se actualizan solas en [docs/RESULTADOS.md](docs/RESULTADOS.md).

![Principal comprador de la palma de Nariño, año por año](docs/capturas/detalle.webp)

## Qué haría con esto

Los números sirven si cambian una decisión. El tablero ubica a cada país según cuánto compra y qué tan seguido lo hace, y de ahí saca cuatro prioridades:

1. **Asegurar a India y Camerún.** Pagan el 25 % de las ventas, pero compraron solo 4 o 5 meses del último año. Un contrato anual o pedidos programados volverían predecible ese ingreso.
2. **Prepararse por si Estados Unidos compra menos.** Paga el 34,5 %. Si repitiera su peor caída (38 %), Nariño perdería US$33,8 millones, el 13 % del total.
3. **Buscar compradores para la palma.** Es el 28 % de las ventas, India compra el 56 % y ninguna parte va a países que compren todos los meses.
4. **Meta medible: bajar el HHI a 0,15.** Se logra si China, Ecuador, España y Corea del Sur, que ya compran casi todos los meses, compran US$29 millones más al año.

![Matriz de compradores y prioridades de Nariño](docs/capturas/decisiones.webp)

Las mismas reglas se aplican a las ventas de cualquier negocio que suba su archivo. Están en [docs/analisis.js](docs/analisis.js) y tienen pruebas con casos que se verifican a mano.

## Qué resuelve

El DANE publica cada mes las declaraciones de exportación, pero en archivos sueltos, con formatos que cambian y códigos difíciles de leer. Este proyecto los convierte en una respuesta para quien exporta o apoya a exportadores: de quién se depende, si ese comprador es constante y cuánto se perdería.

## Qué puede hacer

- Detecta qué archivos publicó o corrigió el DANE y descarga solo esos.
- Une 190 meses, 2011 a 2026, en una sola base.
- Calcula participación, HHI, tres primeros compradores y frecuencia de compra para Nariño, Colombia y los demás departamentos.
- Simula la caída de cualquier comprador, en la web o en Excel.
- Convierte el resultado en prioridades: ubica a cada comprador en una matriz (cuidar, asegurar, hacer crecer, ocasionales) y calcula cuánto habría que venderles a los compradores constantes para bajar la concentración.
- Analiza el archivo de cualquier negocio: reconoce las columnas, limpia los datos, explica qué filas dejó fuera y muestra las gráficas.
- Compara sus totales con el boletín oficial y se detiene si no cuadran.
- Se ejecuta solo dos veces al mes y guarda los datos nuevos.

## Analizar tus propias ventas

1. Abre el [tablero](https://nekoyanten.github.io/exportaciones-narino/) y toca **Analizar mis datos**.
2. Elige un Excel (.xlsx) o CSV con una venta por fila. Necesita quién compró y por cuánto; la fecha y el producto son opcionales. Hay un ejemplo inventado para probar.
3. Confirma las columnas y toca **Ver el análisis**.

El archivo no se envía a ningún servidor: se lee y se calcula en el navegador.

## Tecnologías

| Herramienta | Para qué |
|---|---|
| Python (pandas) | Descargar, limpiar y unificar los archivos |
| SQL (DuckDB) | Modelo en estrella, indicadores y validaciones |
| Excel | Cálculo del riesgo con fórmulas y simulador |
| JavaScript, HTML y CSS | Tablero web y análisis de archivos propios, sin servidor |
| Power BI | Versión en construcción: consultas, medidas y diseño en [powerbi/](powerbi/GUIA-TABLERO.md) |
| GitHub Actions | Actualización programada |
| pytest | Pruebas con casos que se verifican a mano |

```
DANE  →  Python  →  SQL  →  validaciones  →  CSV    →  Power BI
          limpia    modela     compara        Excel  →  simulador
                               con el boletín JSON   →  tablero web
```

## Cómo ejecutarlo

Necesitas Python 3.11 o superior.

```bash
git clone https://github.com/NekoYanten/exportaciones-narino.git
cd exportaciones-narino
python -m venv .venv
source .venv/Scripts/activate      # en Linux o Mac: source .venv/bin/activate
pip install -r requirements.txt
python -m pipeline --sin-descargar # usa los datos incluidos; tarda segundos
```

Para consultar al DANE y traer lo nuevo: `python -m pipeline`. Para las pruebas: `python -m pytest` y `node --test tests/*.mjs`.

Para ver el tablero en tu equipo: `python -m http.server -d docs` y abre `http://localhost:8000`.

## Decisiones y aprendizajes

- **Doce meses móviles en lugar de meses sueltos.** El café tiene cosecha y la palma sale por barcos. Un mes solo mide el calendario, no la dependencia.
- **La zona franca no es un comprador extranjero.** Entre 2016 y 2020 salieron de Nariño US$152 millones en oro hacia zonas francas colombianas. Contarlas como destino falsea el resultado.
- **No confiar en una columna solo porque es oficial.** Hasta 2024, el código ISO de país del archivo original trae errores (filas de Panamá marcadas como Islas Marianas). Uso el código numérico y la tabla de correspondencia del DANE.
- **El HHI no basta.** Trata igual a quien compra cada mes y a quien compró un solo barco. Por eso agregué la frecuencia de compra.
- **Un tablero no basta si no dice qué hacer.** La primera versión mostraba cifras y gráficas. La matriz de compradores y la meta de diversificación responden a otra pregunta: qué haría alguien de una cooperativa al día siguiente de verlo.
- **Validar antes de publicar.** Diez totales se comparan con el boletín del DANE. En este corte la diferencia es cero.

El detalle está en [docs/METODOLOGIA.md](docs/METODOLOGIA.md) y las fuentes, en [docs/FUENTES.md](docs/FUENTES.md).

## Límites

- "Comprador" es el **país** de destino. Los datos no dicen qué empresa compra.
- Las cifras son provisionales y el DANE las corrige.
- Solo hay bienes: no incluye servicios ni comercio informal de frontera.

## Estado

Datos, modelo, Excel, tablero web y actualización programada: funcionando. Tablero de Power BI: pendiente, con diseño, consultas y medidas listos.

La lectura de Excel en el navegador usa [read-excel-file](https://www.npmjs.com/package/read-excel-file), con licencia MIT.

---

Nicolas Yantén · [Portafolio](https://nekoyanten.github.io)
De datos dispersos a algo con forma.
