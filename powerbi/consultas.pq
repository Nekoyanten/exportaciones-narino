// CONSULTAS DE POWER QUERY
// Para cada bloque: Inicio > Transformar datos > Nuevo origen > Consulta en blanco > Editor avanzado.
// Borra lo que haya, pega el bloque y ponle a la consulta el nombre indicado.
// "en-US" es a propósito: los archivos usan punto decimal y así se leen bien en un equipo en español.

// ===== Origen =====
"https://raw.githubusercontent.com/NekoYanten/exportaciones-narino/main/datos/salida/"

// ===== Hechos =====
let
    Archivo = Binary.Decompress(Web.Contents(Origen, [RelativePath = "hechos_exportaciones.csv.gz"]), Compression.GZip),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"fecha", type date},
        {"departamento_id", Int64.Type},
        {"pais_id", type text},
        {"producto_id", type text},
        {"fob_usd", Int64.Type},
        {"kilos", Int64.Type},
        {"registros", Int64.Type}
    }, "en-US")
in
    Tipos

// ===== Aduana =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "hechos_aduana.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"fecha", type date},
        {"aduana", type text},
        {"departamento_id", Int64.Type},
        {"pais_id", type text},
        {"producto_id", type text},
        {"fob_usd", type number}
    }, "en-US")
in
    Tipos

// ===== Fecha =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "dim_fecha.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"fecha", type date},
        {"anio", Int64.Type},
        {"mes_num", Int64.Type},
        {"mes_nombre", type text},
        {"trimestre", type text}
    }, "en-US")
in
    Tipos

// ===== Pais =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "dim_pais.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"pais_id", type text},
        {"pais", type text},
        {"bloque", type text},
        {"es_zona_franca", type logical}
    }, "en-US")
in
    Tipos

// ===== Departamento =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "dim_departamento.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"departamento_id", Int64.Type},
        {"departamento", type text}
    }, "en-US")
in
    Tipos

// ===== Producto =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "dim_producto.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"producto_id", type text},
        {"producto", type text},
        {"grupo", type text}
    }, "en-US")
in
    Tipos

// ===== Compradores =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "compradores_narino.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"puesto", Int64.Type},
        {"pais_id", type text},
        {"pais", type text},
        {"fob_12m", type number},
        {"participacion", type number},
        {"meses_con_compra", Int64.Type},
        {"tipo_comprador", type text},
        {"peor_caida", type number},
        {"impacto_si_se_repite", type number}
    }, "en-US")
in
    Tipos

// ===== Comparacion =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "comparacion_departamentos.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"puesto", Int64.Type},
        {"departamento", type text},
        {"fob_12m", type number},
        {"hhi", type number},
        {"cr1", type number},
        {"principal", type text}
    }, "en-US")
in
    Tipos

// ===== Sensibilidad =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "sensibilidad.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"orden", Int64.Type},
        {"caso", type text},
        {"fob_usd", type number},
        {"hhi", type number},
        {"cr1", type number},
        {"principal", type text}
    }, "en-US")
in
    Tipos

// ===== Conciliacion =====
let
    Archivo = Web.Contents(Origen, [RelativePath = "conciliacion.csv"]),
    Tabla = Csv.Document(Archivo, [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Encabezados = Table.PromoteHeaders(Tabla, [PromoteAllScalars = true]),
    Tipos = Table.TransformColumnTypes(Encabezados, {
        {"concepto", type text},
        {"periodo", type text},
        {"oficial_miles_usd", type number},
        {"proyecto_miles_usd", type number},
        {"diferencia", type number}
    }, "en-US")
in
    Tipos
