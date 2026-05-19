# Exports Viz

Visualizacion estatica de exportaciones desde puerto/lugar de salida en Colombia hacia pais destino:

- Flujo visible: `COD_SAL -> COD_PAI4`
- Filtros: anio, `COD_SAL`, `VIA`, `MODAD` y uno o varios capitulos arancelarios

La app consume JSON estaticos en `data/`, siguiendo la misma logica de `mip-shock-viz`.

## Datos

Copiar desde:

```text
outputs_expo_desde_2001/export_viz_data/
```

hacia:

```text
exports-viz/data/
```

Archivos esperados:

```text
manifest.json
exports_year_2004.json
...
exports_year_2025.json
ne_110m_admin_0_countries.zip
codsal_locations.json
```

Despues de copiar una tanda nueva desde el notebook, correr:

```bash
node scripts/clean-json.js data
```

Esto cambia valores `NaN`/`Infinity` a `null`, para que los archivos sean JSON valido en navegador.

## Mapa mundial

La primera version deja el mapa mundial oficial de Natural Earth embebido localmente en:

```text
data/ne_110m_admin_0_countries.zip
```

La app lo carga con `shpjs`. Natural Earth trae campos como `ISO_A3`, `ADM0_A3` y equivalentes; la visualizacion los cruza contra `COD_PAI4`.

Fuente descargada:

```text
https://naciscdn.org/naturalearth/110m/cultural/ne_110m_admin_0_countries.zip
```

## Pendientes de datos

`codsal_locations.json` es un catalogo inicial editable de coordenadas para `COD_SAL`. Conviene reemplazarlo o validarlo con una fuente oficial de puntos portuarios/aeroportuarios.
