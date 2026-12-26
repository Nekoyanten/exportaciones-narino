"""Paso 2. Convierte los archivos mensuales del DANE en una tabla anual limpia.

Los 16 años no vienen iguales. Cambian el separador, la codificación, el formato
de los números, las columnas y hasta el código de los países.
"""
import io
import zipfile

import pandas as pd

from . import config

COLUMNAS = ["FECH", "PAIS", "ADUA", "DPTO1", "POSAR", "PNK", "FOBDOL"]


def a_numero(serie, separador):
    """Los archivos con ';' escriben 1.401,40 y los de ',' escriben 1401.40."""
    s = serie.str.strip()
    if separador == ";":
        s = s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    return pd.to_numeric(s.replace({"": None, "-": "0"}))


def leer_mes(contenido):
    """Lee un CSV mensual (bytes) y lo devuelve con tipos y nombres propios."""
    cabecera = contenido.split(b"\n", 1)[0]
    separador = ";" if cabecera.count(b";") > cabecera.count(b",") else ","
    try:
        contenido.decode("utf-8")
        codificacion = "utf-8-sig"
    except UnicodeDecodeError:
        codificacion = "latin-1"

    df = pd.read_csv(io.BytesIO(contenido), sep=separador, encoding=codificacion,
                     dtype=str, keep_default_na=False)
    df.columns = [c.strip().strip('"') for c in df.columns]
    faltan = set(COLUMNAS) - set(df.columns)
    if faltan:
        raise ValueError(f"Faltan columnas: {sorted(faltan)}")

    df = df[df["FECH"].str.strip() != ""]          # hay filas vacías al final
    fecha = df["FECH"].str.strip().str.zfill(4)    # 2610 = octubre de 2026
    return pd.DataFrame({
        "anio": 2000 + fecha.str[:2].astype(int),
        "mes": fecha.str[2:].astype(int),
        "pais_cod": df["PAIS"].str.strip().str.zfill(3),
        "aduana_id": pd.to_numeric(df["ADUA"].str.strip(), errors="coerce").fillna(0).astype(int),
        "departamento_id": pd.to_numeric(df["DPTO1"].str.strip(), errors="coerce").fillna(0).astype(int),
        "partida": df["POSAR"].str.strip().str.zfill(10).str[:4],
        "kilos": a_numero(df["PNK"], separador),
        "fob_usd": a_numero(df["FOBDOL"], separador),
    })


def resumir(df):
    """Agrupa por mes. La aduana solo se conserva para Nariño e Ipiales."""
    df = df.copy()
    df["aduana_id"] = df["aduana_id"].where(
        (df["departamento_id"] == config.NARINO) | (df["aduana_id"] == config.IPIALES), 0)
    claves = ["anio", "mes", "departamento_id", "pais_cod", "partida", "aduana_id"]
    return (df.groupby(claves, as_index=False)
              .agg(fob_usd=("fob_usd", "sum"), kilos=("kilos", "sum"),
                   registros=("fob_usd", "size"))
              .round({"fob_usd": 2, "kilos": 2}))


def limpiar_anio(anio, ruta_zip):
    partes = []
    with zipfile.ZipFile(ruta_zip) as externo:
        for nombre in externo.namelist():
            if not nombre.lower().endswith(".zip"):
                continue
            with zipfile.ZipFile(io.BytesIO(externo.read(nombre))) as interno:
                csv = [n for n in interno.namelist() if n.lower().endswith(".csv")]
                if len(csv) != 1:
                    raise ValueError(f"{anio}/{nombre}: se esperaba un CSV y hay {len(csv)}")
                mes = leer_mes(interno.read(csv[0]))
            if mes["anio"].nunique() != 1 or mes["mes"].nunique() != 1 or mes["anio"].iat[0] != anio:
                raise ValueError(f"{anio}/{nombre}: trae fechas de otro periodo")
            partes.append(resumir(mes))

    meses = [p["mes"].iat[0] for p in partes]
    if sorted(meses) != list(range(1, len(meses) + 1)):
        raise ValueError(f"{anio}: meses repetidos o faltantes: {sorted(meses)}")
    return pd.concat(partes, ignore_index=True).sort_values(
        ["anio", "mes", "departamento_id", "pais_cod", "partida", "aduana_id"])
