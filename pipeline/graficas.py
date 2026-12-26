"""Genera las imágenes del README con los datos del último corte."""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Patch

from . import config
from .entregar import num

VERDE, AMBAR, GRIS, TINTA, TENUE = "#008573", "#C2610C", "#8A9A98", "#16302E", "#5B6F6C"
FUENTE = "Fuente: DANE, microdatos de exportaciones (cifras provisionales). FOB, sin zonas francas."
plt.rcParams.update({"font.family": "DejaVu Sans", "text.color": TINTA, "axes.edgecolor": "#C9D4D2",
                     "axes.labelcolor": TENUE, "xtick.color": TENUE, "ytick.color": TINTA,
                     "axes.spines.top": False, "axes.spines.right": False, "font.size": 12})


def _lienzo(titulo, subtitulo):
    fig = plt.figure(figsize=(16, 10), dpi=100, facecolor="white")
    fig.text(0.05, 0.925, titulo, fontsize=25, fontweight="bold")
    fig.text(0.05, 0.878, subtitulo, fontsize=14.5, color=TENUE)
    fig.text(0.05, 0.03, FUENTE, fontsize=11, color=TENUE)
    return fig


def _guardar(fig, nombre):
    config.CAPTURAS.mkdir(parents=True, exist_ok=True)
    fig.savefig(config.CAPTURAS / nombre, pil_kwargs={"quality": 90})
    plt.close(fig)


def portada(con, h):
    n = h["narino"]
    corte = h["hasta"].strftime("%m/%Y")
    fig = _lienzo(
        f"Tres países compran el {num(n['cr3']*100, 0)} % de lo que exporta Nariño",
        f"US${num(n['fob_12m']/1e6, 0)} millones en 12 meses (corte {corte}). "
        f"El {num(n['ventas_frecuentes']*100, 0)} % va a países que compran casi todos los meses.")

    ax = fig.add_axes([0.13, 0.12, 0.33, 0.66])
    top = con.execute("SELECT pais, participacion, tipo_comprador FROM compradores_narino WHERE puesto <= 8 ORDER BY puesto DESC").fetchall()
    ax.barh([t[0] for t in top], [t[1] * 100 for t in top], height=0.62,
            color=[VERDE if t[2] == "Frecuente" else AMBAR for t in top])
    for i, t in enumerate(top):
        ax.text(t[1] * 100 + 0.6, i, f"{num(t[1]*100)} %", va="center", fontsize=12.5)
    ax.set_title("Participación en las ventas, por país", loc="left", fontsize=14, fontweight="bold", pad=40)
    ax.legend(handles=[Patch(color=VERDE, label="Compró 9 meses o más"), Patch(color=AMBAR, label="Compró menos de 9")],
              frameon=False, ncols=2, loc="lower left", bbox_to_anchor=(-0.02, 1.0), fontsize=11.5, handlelength=1)
    ax.spines["left"].set_visible(False); ax.spines["bottom"].set_visible(False)
    ax.set_xticks([]); ax.tick_params(left=False, labelsize=12.5)

    ax = fig.add_axes([0.56, 0.12, 0.36, 0.66])
    for ambito, color, ancho in (("Colombia", GRIS, 2), ("Nariño", VERDE, 2.8)):
        serie = con.execute("SELECT corte, hhi FROM indicadores WHERE ambito = ? ORDER BY corte", [ambito]).fetchall()
        ax.plot([s[0] for s in serie], [s[1] for s in serie], color=color, lw=ancho)
        ax.annotate(f" {ambito}\n {num(serie[-1][1], 3)}", (serie[-1][0], serie[-1][1]), va="center",
                    fontsize=12.5, fontweight="bold", annotation_clip=False)
    limite = ax.axhline(0.18, color=AMBAR, lw=1.4, ls=(0, (5, 4)), label="0,18: desde aquí, concentración alta")
    ax.legend(handles=[limite], frameon=False, loc="lower left", bbox_to_anchor=(-0.02, 1.0), fontsize=11.5)
    ax.set_title("Concentración por destino (HHI, 12 meses móviles)", loc="left", fontsize=14, fontweight="bold", pad=40)
    ax.set_ylim(0, 0.5); ax.set_yticks([0, 0.1, 0.2, 0.3, 0.4, 0.5], ["0", "0,1", "0,2", "0,3", "0,4", "0,5"])
    ax.grid(axis="y", color="#E9EFEE"); ax.set_axisbelow(True); ax.tick_params(left=False)
    _guardar(fig, "portada.webp")


def anios_cambiando(principales):
    """Cuántos años seguidos, contando desde el último, cambió el principal comprador."""
    n = 0
    for antes, despues in zip(reversed(principales[:-1]), reversed(principales[1:])):
        if antes == despues:
            break
        n += 1
    return n


def detalle(con, h):
    datos = con.execute("""
        WITH v AS (SELECT year(fecha) AS anio, pais, sum(fob_usd) / 1e6 AS fob
                   FROM hechos JOIN dim_pais USING (pais_id)
                   WHERE departamento_id = 52 AND producto_id = '1511' AND NOT es_zona_franca
                   GROUP BY ALL)
        SELECT anio, sum(fob) AS total, arg_max(pais, fob) AS principal, max(fob) AS mayor
        FROM v GROUP BY anio ORDER BY anio""").fetchall()
    hasta = h["hasta"]
    seguidos = anios_cambiando([d[2] for d in datos])
    titulo = (f"La palma de Nariño lleva {seguidos} años cambiando de comprador principal"
              if seguidos >= 2 else "Principal comprador de la palma de Nariño, año por año")
    fig = _lienzo(titulo, "Exportaciones de aceite de palma en millones de dólares. Sobre cada barra, el país que más compró y su parte del total.")
    ax = fig.add_axes([0.06, 0.13, 0.9, 0.68])
    x = range(len(datos))
    ax.bar(x, [d[3] for d in datos], color=AMBAR, width=0.66, label="Principal comprador del año")
    ax.bar(x, [d[1] - d[3] for d in datos], bottom=[d[3] for d in datos], color="#D5DEDC", width=0.66,
           edgecolor="white", linewidth=1.5, label="Demás países")
    tope = max(d[1] for d in datos)
    corto = {"República Dominicana": "R. Dom.", "Estados Unidos": "EE. UU."}
    for i, d in enumerate(datos):
        ax.text(i, d[1] + tope * 0.015, f"{corto.get(d[2], d[2])}\n{num(d[3]/d[1]*100, 0)} %", ha="center", fontsize=11.5)
    parcial = hasta.month < 12
    ax.set_xticks(list(x), [f"{d[0]}*" if parcial and d[0] == hasta.year else str(d[0]) for d in datos], fontsize=12.5)
    if parcial:
        fig.text(0.96, 0.03, f"* Datos hasta el mes {hasta.month}", fontsize=11, color=TENUE, ha="right")
    ax.set_ylim(0, tope * 1.12); ax.set_ylabel("Millones de US$ FOB")
    ax.grid(axis="y", color="#E9EFEE"); ax.set_axisbelow(True); ax.tick_params(left=False)
    ax.legend(frameon=False, loc="upper left", fontsize=12.5)
    _guardar(fig, "detalle.webp")
