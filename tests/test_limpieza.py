"""Los archivos del DANE cambian de formato según el año: aquí se cubre cada caso."""
import pytest

from pipeline import descargar, limpiar

COLS = ["FECH", "ADUA", "PAIS", "COD_PAI4", "DPTO1", "POSAR", "PNK", "FOBDOL"]


def archivo(filas, sep, codificacion, cabecera=COLS):
    return ("\r\n".join(sep.join(f) for f in [cabecera, *filas]) + "\r\n").encode(codificacion)


def test_formato_antiguo_coma_y_punto_decimal():
    df = limpiar.leer_mes(archivo([["1104", "35", "23", "DEU", "52", "901119000", "107.5", "1256.5"]], ",", "latin-1"))
    fila = df.iloc[0]
    assert (fila.anio, fila.mes, fila.pais_cod) == (2011, 4, "023")
    assert fila.partida == "0901"             # se recupera el cero que el archivo perdió
    assert (fila.kilos, fila.fob_usd) == (107.5, 1256.5)


def test_formato_nuevo_punto_y_coma_con_miles_y_espacios():
    cab = COLS[:-2] + [" PNK ", " FOBDOL "]
    df = limpiar.leer_mes(archivo([["2601", "40", "356", "IND", "52", "1511100000", " 1.220,00 ", " 1.401,40 "]], ";", "utf-8-sig", cab))
    assert (df.kilos[0], df.fob_usd[0]) == (1220.0, 1401.4)


def test_decimales_sin_separador_de_miles_en_archivo_nuevo():
    df = limpiar.leer_mes(archivo([["2501", "40", "356", "IND", "52", "1511100000", "23726,50", "23800"]], ";", "utf-8-sig"))
    assert (df.kilos[0], df.fob_usd[0]) == (23726.5, 23800.0)


def test_ignora_filas_vacias_y_avisa_si_falta_una_columna():
    vacia = [""] * len(COLS)
    df = limpiar.leer_mes(archivo([["1303", "1", "249", "USA", "5", "603199000", "1", "2"], vacia], ",", "latin-1"))
    assert len(df) == 1
    with pytest.raises(ValueError, match="FOBDOL"):
        limpiar.leer_mes(archivo([], ",", "latin-1", COLS[:-1]))


def test_un_valor_ilegible_detiene_el_proceso():
    with pytest.raises(ValueError):
        limpiar.leer_mes(archivo([["1303", "1", "249", "USA", "5", "603199000", "1", "dos"]], ",", "latin-1"))


def test_solo_se_descarga_lo_nuevo_o_corregido():
    html = "mostrarModal('Expo_2025.zip' , 'https://x/download/1 ') mostrarModal('Expo_2026.zip' , 'https://x/download/9 ')"
    enlaces = descargar.leer_enlaces(html)
    assert enlaces == {2025: "https://x/download/1", 2026: "https://x/download/9"}
    estado = {"2025": "https://x/download/1", "2026": "https://x/download/2"}
    assert descargar.pendientes(enlaces, estado, lambda a: True) == [2026]
    assert descargar.pendientes(enlaces, estado, lambda a: a != 2025) == [2025, 2026]
