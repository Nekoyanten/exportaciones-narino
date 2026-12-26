"""Se prueba el SQL real con ventas inventadas, tan simples que se verifican a mano."""
import pandas as pd
import pytest

from pipeline import graficas, modelo, tablero, validar

# Códigos ALADI (hasta 2024) y M49 (desde 2025) de los mismos países.
EEUU, ECUADOR, BELGICA, ZONA_FRANCA = ("249", "840"), ("239", "218"), ("087", "056"), ("901", "901")


def ventas(lista, hasta=(2025, 12)):
    """lista: (año, mes, país, valor). Completa con cero los 24 meses que terminan en `hasta`."""
    filas = [dict(anio=a, mes=m, departamento_id=52, pais_cod=p[a >= 2025], partida="0901",
                  aduana_id=35, fob_usd=float(v), kilos=1.0, registros=1) for a, m, p, v in lista]
    # Antioquia vende algo cada mes para que el calendario no tenga huecos.
    for a in (hasta[0] - 1, hasta[0]):
        filas += [dict(anio=a, mes=m, departamento_id=5, pais_cod=EEUU[a >= 2025], partida="0603",
                       aduana_id=0, fob_usd=1.0, kilos=1.0, registros=1) for m in range(1, 13)]
    return pd.DataFrame(filas)


@pytest.fixture
def construir(tmp_path):
    def _construir(lista):
        ventas(lista).to_parquet(tmp_path / "datos.parquet")
        return modelo.construir(tmp_path)
    return _construir


def narino(con):
    return con.execute("SELECT * FROM indicadores WHERE ambito = 'Nariño' ORDER BY corte DESC LIMIT 1").df().iloc[0]


def test_hhi_con_participaciones_50_30_20(construir):
    n = narino(construir([(2025, 1, EEUU, 50), (2025, 2, ECUADOR, 30), (2025, 3, BELGICA, 20)]))
    assert n.hhi == pytest.approx(0.25 + 0.09 + 0.04)          # 0,38
    assert n.compradores_equivalentes == pytest.approx(1 / 0.38)
    assert (n.cr1, n.cr3) == (pytest.approx(0.5), pytest.approx(1.0))
    assert (n.pais_principal, n.nivel) == ("USA", "Alta")


def test_un_solo_comprador_es_concentracion_total(construir):
    assert narino(construir([(2025, 5, ECUADOR, 80)])).hhi == pytest.approx(1)


def test_las_zonas_francas_no_cuentan_como_comprador(construir):
    n = narino(construir([(2025, 1, EEUU, 50), (2025, 1, ECUADOR, 50), (2025, 1, ZONA_FRANCA, 900)]))
    assert (n.fob_12m, n.hhi) == (pytest.approx(100), pytest.approx(0.5))


def test_la_ventana_toma_12_meses_y_une_los_dos_codigos_de_pais(construir):
    con = construir([(2024, 12, ECUADOR, 999), (2025, 1, ECUADOR, 40), (2025, 12, EEUU, 60)])
    assert narino(con).fob_12m == pytest.approx(100)           # diciembre de 2024 ya no entra
    previo = con.execute("SELECT fob_12m FROM indicadores WHERE ambito='Nariño' AND corte='2025-01-01'").fetchone()[0]
    assert previo == pytest.approx(1039)                       # 239 y 218 son el mismo Ecuador
    assert con.execute("SELECT count(DISTINCT pais_id) FROM hechos WHERE departamento_id=52").fetchone()[0] == 2


def test_comprador_frecuente_exige_nueve_meses(construir):
    con = construir([(2025, m, EEUU, 10) for m in range(1, 10)] + [(2025, 1, BELGICA, 10)])
    assert narino(con).ventas_frecuentes == pytest.approx(0.9)
    tipos = dict(con.execute("SELECT pais_id, tipo_comprador FROM compradores_narino").fetchall())
    assert tipos == {"USA": "Frecuente", "BEL": "Ocasional"}


def test_peor_caida_y_su_impacto(construir):
    # Ecuador pasa de 100 a 25 (-75 %) y hoy pesa 25 de 100.
    con = construir([(2024, 12, ECUADOR, 100), (2025, 12, ECUADOR, 25), (2025, 12, EEUU, 75)])
    caida, impacto = con.execute("SELECT peor_caida, impacto_si_se_repite FROM compradores_narino WHERE pais_id='ECU'").fetchone()
    assert (caida, impacto) == (pytest.approx(-0.75), pytest.approx(-0.1875))
    assert con.execute("SELECT peor_caida FROM compradores_narino WHERE pais_id='USA'").fetchone()[0] is None


def test_las_validaciones_detienen_un_pais_desconocido(construir):
    con = construir([(2025, 1, ("000", "000"), 1000)])
    with pytest.raises(SystemExit):
        validar.comprobar_modelo(con)


def test_se_detiene_si_no_cuadra_con_el_boletin(construir, monkeypatch):
    con = construir([(2024, 1, EEUU, 1000), (2025, 1, EEUU, 1000)])
    base = {c[0]: (1.0, 1.0) for c in validar.CONTROLES}
    monkeypatch.setattr(validar, "CONTROLES", [validar.CONTROLES[-1]])
    monkeypatch.setattr(validar, "leer_anexo", lambda _: (2025, 12, base))
    assert validar.conciliar(con, "x").diferencia.abs().max() < 1e-9
    monkeypatch.setattr(validar, "leer_anexo", lambda _: (2025, 12, {k: (1.0, 1.1) for k in base}))
    with pytest.raises(SystemExit):
        validar.conciliar(con, "x")


def test_anios_seguidos_cambiando_de_comprador():
    assert graficas.anios_cambiando(["ESP", "ESP", "MEX", "USA"]) == 2
    assert graficas.anios_cambiando(["ESP", "MEX", "MEX"]) == 0


def test_el_tablero_web_da_el_mismo_hhi_que_el_modelo(construir):
    con = construir([(2025, 1, EEUU, 50), (2025, 2, ECUADOR, 30), (2025, 2, EEUU, 0), (2025, 3, BELGICA, 20)])
    datos = tablero.armar(con)["ambitos"]["Nariño"]
    assert datos["hhi"][-1] == pytest.approx(narino(con).hhi, abs=1e-4)
    # El último número marca los meses con compra, un bit por mes: enero = 2, febrero = 4.
    assert {d[0]: (d[2], d[3]) for d in datos["destinos"]} == {
        "Estados Unidos": (50, 2), "Ecuador": (30, 4), "Bélgica": (20, 8)}
