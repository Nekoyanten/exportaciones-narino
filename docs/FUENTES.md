# Fuentes de datos

Todas son públicas, gratuitas y del DANE. No requieren registro.

| Fuente | Para qué se usa | Dónde |
|---|---|---|
| Microdatos de exportaciones 2011-2024 | Base del análisis | [Catálogo 472](https://microdatos.dane.gov.co/index.php/catalog/472/get-microdata) |
| Microdatos de exportaciones desde 2025 | Base del análisis | [Catálogo 859](https://microdatos.dane.gov.co/index.php/catalog/859/get-microdata) |
| Correspondencia de países ALADI-M49 | Unir los dos sistemas de códigos | Catálogo 859, documentos |
| Anexo del boletín mensual | Comprobar los totales | [Página de exportaciones](https://www.dane.gov.co/index.php/estadisticas-por-tema-2/comercio-internacional/exportaciones) |
| Ficha metodológica DSO-EXPO-FME-001 | Definiciones | Catálogo 859, documentos |

El origen de los registros son las declaraciones de exportación que la DIAN entrega al DANE. Hay un archivo por año, con un archivo mensual adentro. El más reciente usado aquí es octubre de 2026.

## Campos usados

| Campo original | Significado | Uso |
|---|---|---|
| `FECH` | Año y mes: `2610` es octubre de 2026 | Tiempo |
| `PAIS` | Código numérico del país de destino | Comprador |
| `DPTO1` | Departamento de **origen**: donde se produjo o tuvo su última fase | Filtrar Nariño (52) |
| `ADUA` | Aduana de salida | Frontera (Ipiales es 37) |
| `POSAR` | Posición arancelaria de 10 dígitos | Producto; se usan los 4 primeros |
| `FOBDOL` | Valor FOB en dólares | Medida principal |
| `PNK` | Peso neto en kilos | Volumen |

`DPTO2` es el departamento de **procedencia**: desde donde se despachó. No se usa para decir "lo que exporta Nariño", porque contaría mercancía de paso.

## Lo que cambia entre años

| Cambio | Cómo se resuelve |
|---|---|
| Separador `,` con decimales `1401.40`, o `;` con `1.401,40` | Se detecta en cada archivo |
| Codificación Latin-1 o UTF-8 | Se detecta en cada archivo |
| La posición arancelaria a veces pierde el cero inicial | Se completa a 10 dígitos |
| El NIT y la razón social desaparecen en dos meses de 2022 y en todos desde 2023 | No se usan |
| Países en código ALADI hasta 2024 y M49 desde 2025 | Se unifican con la tabla oficial |
| El código ISO trae errores hasta 2024 | No se usa |
| En 2011 el petróleo aparece con el departamento 1 | Pasa a "sin departamento" |

## Limitaciones

1. **País no es empresa.** El dato llega hasta el país de destino. Un país puede esconder un solo importador o cien.
2. **Destino conocido, no consumo final.** Un país puede recibir y reexportar.
3. **Cifras provisionales.** El DANE reemplaza archivos ya publicados. El proceso lo detecta y los vuelve a descargar.
4. **Petróleo sin departamento.** La mayor parte figura sin departamento de origen. Afecta la comparación entre departamentos, no a Nariño.
5. **FOB en dólares corrientes.** Un aumento puede ser precio y no cantidad. Por eso también se guarda el peso.
6. **No declarados.** Entre 2013 y 2018 hay ventas, sobre todo de petróleo, sin país declarado. El máximo es 1,7 % del total nacional en 2014. En Nariño no hay.
7. **Diferencias históricas.** Al comparar 14 países desde 2011 con la serie oficial por destino, todo coincide salvo cinco casos: Panamá 2012 (−0,1 %), 2013 (−12,8 %) y 2014 (−1,1 %), y Estados Unidos (−0,7 %) y China (−0,4 %) en 2016. No afectan las cifras actuales.
