"""Paso 3. Construye la base de datos con los archivos de la carpeta sql/."""
import duckdb
import pandas as pd

from . import config

REFERENCIAS = ("paises", "codigos_pais", "departamentos", "productos", "aduanas")
# Son códigos, no cantidades: como texto conservan el cero inicial (0901 = café).
COMO_TEXTO = {"codigo": str, "producto_id": str}


def construir(anuales=None, base=":memory:"):
    con = duckdb.connect(str(base))
    patron = str((anuales or config.ANUALES) / "*.parquet")
    con.execute("CREATE OR REPLACE TABLE limpio AS SELECT * FROM read_parquet(?)", [patron])
    for nombre in REFERENCIAS:
        tabla = pd.read_csv(config.REFERENCIA / f"{nombre}.csv", dtype=COMO_TEXTO)
        con.register("tabla", tabla)
        con.execute(f"CREATE OR REPLACE TABLE ref_{nombre} AS SELECT * FROM tabla")
        con.unregister("tabla")
    for archivo in ("01_modelo", "02_indicadores", "03_riesgo"):
        con.execute((config.SQL / f"{archivo}.sql").read_text(encoding="utf-8"))
    return con
