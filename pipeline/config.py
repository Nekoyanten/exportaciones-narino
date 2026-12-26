"""Rutas y constantes del proyecto. Lo que se ajusta, se ajusta aquí."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
REFERENCIA = RAIZ / "datos" / "referencia"
ANUALES = RAIZ / "datos" / "anuales"
SALIDA = RAIZ / "datos" / "salida"
CRUDOS = RAIZ / "datos" / "crudos"
ESTADO = RAIZ / "datos" / "estado.json"
SQL = RAIZ / "sql"
EXCEL = RAIZ / "excel" / "exportaciones-narino.xlsx"
CAPTURAS = RAIZ / "docs" / "capturas"
RESULTADOS = RAIZ / "docs" / "RESULTADOS.md"

# Catálogos de microdatos del DANE donde se publican los archivos anuales.
CATALOGOS = (472, 859)
URL_CATALOGO = "https://microdatos.dane.gov.co/index.php/catalog/{}/get-microdata"
URL_BOLETIN = (
    "https://www.dane.gov.co/index.php/estadisticas-por-tema-2/"
    "comercio-internacional/exportaciones"
)

PRIMER_ANIO = 2011
NARINO = 52
IPIALES = 37

# Desde 2025 el DANE codifica los países con el estándar M49; antes usaba ALADI.
PRIMER_ANIO_M49 = 2025
