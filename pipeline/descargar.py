"""Paso 1. Averigua qué publicó el DANE y descarga solo lo que cambió.

Cada archivo anual tiene un número de descarga que cambia cuando el DANE lo
reemplaza. Guardar ese número permite saber si un año ya está al día.
"""
import json
import re

import requests

from . import config

SESION = requests.Session()
SESION.headers["User-Agent"] = "Mozilla/5.0 (proyecto academico de analisis de datos)"
ENLACE = re.compile(r"mostrarModal\('Expo_(\d{4})\.zip'\s*,\s*'([^'\s]+)")


def leer_enlaces(html):
    """Devuelve {año: enlace} a partir del HTML de un catálogo."""
    return {int(anio): enlace for anio, enlace in ENLACE.findall(html)}


def publicados():
    enlaces = {}
    for catalogo in config.CATALOGOS:
        r = SESION.get(config.URL_CATALOGO.format(catalogo), timeout=60)
        r.raise_for_status()
        enlaces.update(leer_enlaces(r.text))
    if not enlaces:
        raise RuntimeError("El catálogo del DANE no mostró archivos: ¿cambió la página?")
    return {a: e for a, e in sorted(enlaces.items()) if a >= config.PRIMER_ANIO}


def leer_estado():
    if config.ESTADO.exists():
        return json.loads(config.ESTADO.read_text(encoding="utf-8"))
    return {}


def guardar_estado(estado):
    config.ESTADO.write_text(json.dumps(estado, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def pendientes(enlaces, estado, existe):
    """Años nuevos, reemplazados por el DANE o cuyo archivo limpio no está."""
    return [a for a, e in enlaces.items() if estado.get(str(a)) != e or not existe(a)]


def descargar(anio, enlace):
    config.CRUDOS.mkdir(parents=True, exist_ok=True)
    destino = config.CRUDOS / f"Expo_{anio}.zip"
    parcial = destino.with_suffix(".parcial")
    with SESION.get(enlace, stream=True, timeout=300) as r:
        r.raise_for_status()
        with parcial.open("wb") as f:
            for bloque in r.iter_content(1 << 20):
                f.write(bloque)
    parcial.replace(destino)
    return destino
