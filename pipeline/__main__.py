"""Ejecuta todo el proceso:  python -m pipeline

    --sin-descargar   usa los datos ya guardados, sin consultar al DANE
"""
import argparse

from . import config, descargar, entregar, graficas, libro_excel, limpiar, modelo, tablero, validar


def actualizar_datos():
    enlaces, estado = descargar.publicados(), descargar.leer_estado()
    ruta = lambda anio: config.ANUALES / f"{anio}.parquet"
    anios = descargar.pendientes(enlaces, estado, lambda a: ruta(a).exists())
    print(f"   Años nuevos o corregidos por el DANE: {anios or 'ninguno'}")
    config.ANUALES.mkdir(parents=True, exist_ok=True)
    for anio in anios:
        print(f"   {anio}: descargando y limpiando...", flush=True)
        original = descargar.descargar(anio, enlaces[anio])
        limpiar.limpiar_anio(anio, original).to_parquet(ruta(anio), index=False, compression="zstd")
        original.unlink()                       # el original pesa ~50 MB y ya no se necesita
        estado[str(anio)] = enlaces[anio]
        descargar.guardar_estado(estado)


def main():
    opciones = argparse.ArgumentParser(description="Actualiza los datos y los entregables.")
    opciones.add_argument("--sin-descargar", action="store_true")
    args = opciones.parse_args()

    print("1. Datos del DANE")
    if args.sin_descargar:
        print("   Se usan los datos guardados")
    else:
        actualizar_datos()
    print("2. Modelo SQL")
    con = modelo.construir()
    print("3. Validaciones")
    validar.comprobar_modelo(con)
    conciliacion = validar.conciliacion_guardada() if args.sin_descargar else validar.conciliar(con)
    print("4. Entregables")
    h = entregar.hallazgos(con)
    entregar.escribir_tablas(con, conciliacion)
    entregar.escribir_resumen(con, h)
    tablero.escribir(con)
    libro_excel.crear(con, h, conciliacion)
    graficas.portada(con, h)
    graficas.detalle(con, h)
    print(f"Listo. Datos hasta {h['hasta']:%m/%Y}.")


if __name__ == "__main__":
    main()
