# Tablero de Power BI

Cuatro páginas que responden una pregunta cada una. Los bocetos usan los datos reales de octubre de 2026.

| Página | Pregunta | Boceto |
|---|---|---|
| Resumen | ¿Qué exporta Nariño, a quién y con qué riesgo? | [ver](bocetos/1-resumen.webp) |
| Destinos | ¿Cómo cambió y quién compra hoy? | [ver](bocetos/2-destinos.webp) |
| Riesgo | ¿Qué pasa si un comprador falla? | [ver](bocetos/3-riesgo.webp) |
| Frontera | ¿Qué papel juega Ipiales y cómo está frente a otros? | [ver](bocetos/4-frontera.webp) |

![Boceto de la página de resumen](bocetos/1-resumen.webp)

## 1. Cargar los datos

1. Abre Power BI Desktop con un informe en blanco.
2. **Inicio > Transformar datos**.
3. Crea una consulta en blanco llamada `Origen` y pega el primer bloque de [consultas.pq](consultas.pq). Es la dirección de los datos en GitHub.
4. Repite con los demás bloques. Cada consulta lleva el nombre que indica su título.
5. Si pregunta por el acceso, elige **Anónimo**. Si pregunta por la privacidad, **Público**.
6. **Cerrar y aplicar**.

## 2. Relacionar las tablas

En la vista de modelo, une cada campo arrastrándolo. Todas son de uno a varios y con filtro en una sola dirección.

| Desde (uno) | Hacia `Hechos` (varios) | Hacia `Aduana` (varios) |
|---|---|---|
| `Fecha[fecha]` | `Hechos[fecha]` | `Aduana[fecha]` |
| `Pais[pais_id]` | `Hechos[pais_id]` | `Aduana[pais_id]` |
| `Departamento[departamento_id]` | `Hechos[departamento_id]` | `Aduana[departamento_id]` |
| `Producto[producto_id]` | `Hechos[producto_id]` | `Aduana[producto_id]` |

`Compradores`, `Comparacion`, `Sensibilidad` y `Conciliacion` quedan sin relación: son resultados ya calculados en SQL. Borra cualquier relación que Power BI cree con ellas.

En **Archivo > Opciones > Carga de datos**, desactiva **Fecha y hora automáticas**.

## 3. Crear las medidas

1. **Inicio > Especificar datos**: crea una tabla vacía llamada `Medidas`.
2. Abre la **vista de consultas DAX**, pega [medidas.dax](medidas.dax) y pulsa **Ejecutar**.
3. Compara con esta tabla de control:

| Medida | Debe dar (oct 2026) |
|---|---:|
| FOB 12m | 257.875.226 |
| Variación 12m | 0,9394 |
| HHI | 0,1768 |
| HHI Colombia | 0,1079 |
| Compradores equivalentes | 5,656 |
| Principal destino | Estados Unidos |
| Participación del principal | 0,3446 |
| Participación top 3 | 0,6352 |
| Ventas a frecuentes | 0,6208 |
| Paso por Ipiales 12m | 996.757.575 |
| Origen Nariño por Ipiales 12m | 3.156.074 |

4. Si coincide, pulsa **Actualizar modelo con cambios**. Si no, revisa primero las relaciones.
5. Da formato de porcentaje a las participaciones y variaciones, y tres decimales al HHI.

Para el simulador: **Modelado > Nuevo parámetro > Rango numérico**, nombre `Caida`, de 0 a 1, incremento 0,01, valor predeterminado 0,38. Luego crea:

```dax
Venta perdida = [FOB 12m todos los países] * [Participación del principal] * [Valor Caida]
Golpe al total = [Participación del principal] * [Valor Caida]
```

Power BI crea la medida del valor junto con el parámetro. Si le puso otro nombre, usa ese.

## 4. Armar las páginas

**Vista > Temas > Buscar temas** y elige [tema.json](tema.json). Página de 1280 × 720, fondo `#F3F7F6`, tarjetas blancas.

En todas las páginas pon un filtro de página: `Departamento[departamento]` es `Nariño`.

### Resumen
| Elemento | Campos |
|---|---|
| Título | Tarjeta con `Titular` |
| 4 tarjetas | `FOB 12m`, `Participación del principal`, `HHI`, `Ventas a frecuentes`; como texto de apoyo: `Variación 12m`, `Principal destino`, `Nivel de concentración` |
| Barras horizontales | Eje `Pais[pais]`, valor `Participación`, filtro 8 primeros por `FOB 12m`. Color: formato condicional por valor de campo, `Color comprador` |
| Barras horizontales | Eje `Producto[producto]`, valor `FOB 12m`, 5 primeros |
| Texto | Dos o tres frases con la lectura |

### Destinos
| Elemento | Campos |
|---|---|
| Segmentadores | `Departamento`, `Producto` (sin filtro de página aquí para el departamento) |
| Columnas apiladas | Eje `Fecha[anio]`, valor `FOB sin zonas francas`, leyenda `Producto[producto]` |
| Tabla | `Pais[pais]`, `FOB 12m`, `Participación`, `Meses con compra` |

### Riesgo
| Elemento | Campos |
|---|---|
| Líneas | Eje `Fecha[fecha]`, valores `HHI`, `HHI Colombia` y `Límite alto`. Filtra desde diciembre de 2011: antes no hay 12 meses completos |
| Segmentador | Parámetro `Caida`, con `Venta perdida` y `Golpe al total` en tarjetas |
| Tabla | `Compradores`: país, participación, meses, tipo, peor caída, impacto. 6 primeros |

### Frontera
| Elemento | Campos |
|---|---|
| Tarjetas | `Paso por Ipiales 12m`, `Origen Nariño por Ipiales 12m` |
| Barras horizontales | `Comparacion[departamento]` y `Comparacion[hhi]`, con Nariño en `#008573` y el resto en gris |
| Texto | Por qué importa |

## 5. Reglas de diseño

- El título dice el hallazgo, no el tema.
- Lo más importante arriba a la izquierda; máximo cuatro cifras grandes.
- Verde azulado para compradores frecuentes, naranja para los que no. Siempre con texto, nunca solo color.
- Barras para comparar y líneas para el tiempo. Sin tortas, mapas ni dos ejes.
- Cada término técnico lleva su explicación en la información sobre herramientas.
- Escribe **texto alternativo** en cada visual (Formato > General).

## 6. Actualizar

El botón **Actualizar** lee los datos publicados en este repositorio, que el proceso programado renueva. No hay que copiar archivos.
