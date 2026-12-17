# Workflow details

Background that does not fit in the README: what each step is for, input data, regional settings and scope. Asset folders and names are in [assets.md](assets.md).

## What each step is for

- **Samples (01).** The stable classes map (`01-1`) **is not a product**: it is only the frame for drawing "non-urban" samples. It takes pixels that kept the same cover (woody, herbaceous, non-vegetated, water or agriculture) for at least 20 years in an existing land cover map, and only in the ring around towns, so the model learns to tell urban areas from their surroundings. Urban samples (`01-4`) come from GHSL-derived candidate points for three periods (1985, 2005 and 2020), half from highly built-up areas (`grid_code` 7 to 10) and half from less dense areas (2 to 6).
- **Complementary samples (02-1).** A visual tool: it classifies a single year and shows the result with and without hand-drawn polygons (`ComplUrbano`, `ComplNoUrbano`). Use it to fix areas where the model fails before exporting. The polygons are then pasted into `02-2`.
- **Random Forest (02-2).** One Random Forest is trained per ecoregion and period, in **probability mode**: the output is not a class but the probability (0 to 100) that each pixel is urban. This lets probabilities be smoothed over time and the cut-off chosen later. For each ecoregion and period, `TIPO_MUESTRA` sets how many urban samples are used: the quota in `targetUrbano` (`Original`, about 5,750 in total) or as many as the non-urban samples (`Balanceado`). They are drawn from a pool three times the quota exported by 01-4, and combined with the non-urban samples of 01-3 (about 10,900) and the complementary samples, if any. Pampa1, Pampa2 and Pampa3 share the Pampa samples: each one takes those inside its polygon.
- **Harmonization (03-1).** Averages each year's probability with the two previous and two following years. Before that it fills years without good Landsat imagery: 1985 is replaced by 1986 across the country, and in Patagonia 1987 to 1996 as well.
- **Thresholds (04-1).** Turns probability into urban / non-urban with one threshold per ecoregion and period. For each case either the optimal ROC threshold (`roc`) or a percentile (`p15`) was chosen. Three periods are used: 1985–2004, 2005–2019 and 2020–2025.
- **Integration (05-1).** Joins the ecoregions into one national map. Where two ecoregions overlap, a priority table decides which wins, with exceptions for some cities.
- **Filters (06).** Remove spatial and temporal noise: the spatial filter merges patches and fills holes; TF1 and TF2 remove urban pixels not supported by neighbouring years; TF3 fills a single missing year between two urban years; TF4 makes the series cumulative (once urban, always urban) and keeps 1985 as urban only where 1986 is also urban; the final mask removes urban outside the valid area but keeps RENABAP neighbourhoods.
- **Statistics (07).** Urban area per year by ecoregion and city.
- **Module (08).** Derived products, built on the final map, outside the classification chain:
  - **Urbanization period (08-1):** the first year each pixel was urban, grouped in 5-year classes (1 = 1985, 2 = 1986–1990 … 9 = 2021–2025, 0 = never). Because TF4 makes the series cumulative, this is when urbanization started.
  - **HAND (08-2):** height above the nearest drainage (global HAND, public) in five classes, 142 (0–1 m) to 146 (> 6 m), shown only inside each year's urban area. A proxy for flood exposure.
  - **Slope (08-3):** terrain slope in percent from the ANADEM DEM, in four classes, 132 (≤ 10 %) to 135 (> 30 %), inside each year's urban area.
  - **Intra-urban vegetation (08-4 to 08-7).** 08-4 extracts the holes of every urban patch (non-urban areas fully enclosed by it) as vectors, per ecoregion. 08-5 classifies, per ecoregion and year: inside the urban patch, 241 intra-urban vegetation where the harmonized urban probability (03-1) is below a vegetation threshold (the `p10` or `p7_5` column of the 04-1 threshold table, set in `CRITERIO_VEGETACION`) and 240 otherwise; holes as 242 green, 243 water or 244 other; the surroundings as 245 natural, 246 water, 247 non-vegetated or 248 anthropic, using the land cover map. Green holes under 22 pixels become 241, and a 3-year temporal filter is applied to 241. 08-6 joins the ecoregions with the same priority rules as 05-1 and turns 244 inside parks into 242. 08-7 computes area per class and year by country, ecoregion, province and department.

## Input data

| Data | Format | Used in | Public alternative |
|---|---|---|---|
| Ecoregions (`ecoregions_16`, `ecoregions`) | FeatureCollection, name in `LEVEL_2` | 01-3 and 01-4 / 02 onwards | Ecoregions of Argentina (Burkart et al., 1999), APN / IGN |
| Search area (`search_area`) | FeatureCollection (polygons around towns) | 02 | — (build your own, e.g. a buffer around towns) |
| Urban envelope (`urban_envelope`) | FeatureCollection | 01-4 | — |
| Envelope–buffer ring (`envelope_buffer_ring`) | FeatureCollection with property `FID_Catego` | 01-1 | — |
| Annual land cover map (`lulc_collection`) | Image with bands `classification_YYYY` (MapBiomas legend) | 01-1, 08-5 | MapBiomas Argentina collections, https://argentina.mapbiomas.org |
| Regions to label samples (`REGIONS/region_1…5`) | 5 FeatureCollections | 01-2 | — |
| Urban candidate points (`urban_candidates_1985/2005/2020`) | Point FeatureCollection with `grid_code` | 01-4 | GHSL (`JRC/GHSL/P2023A/...` in GEE) |
| Patagonia outline (`patagonia_outline`) | FeatureCollection | 03-1 | — (optional) |
| Cities with priority exceptions (`overlap_cities`) | FeatureCollection with `LEVEL_2` | 05-1 | — |
| Valid-area mask (`valid_area_mask`) | Image, 1 = urban allowed | 06-6 | — |
| Informal neighbourhoods (`renabap_areas`) | FeatureCollection | 06-6 | RENABAP, https://www.argentina.gob.ar/habitat/renabap |
| Cities for statistics (`capital_cities`) | FeatureCollection with `NOMGL` | 07-1 | — |
| Country boundary (`country_boundary`) | FeatureCollection | 05-1, 06, 08 | `FAO/GAUL/2015/level0` |
| Global HAND | public in GEE (`users/gena/global-hand/hand-100`) | 08-2 | — |
| DEM | ANADEM v1 (`projects/et-brasil/assets/anadem/v1`) | 08-3 | `USGS/SRTMGL1_003`, `COPERNICUS/DEM/GLO30` |
| Urban parks (`parks`) | FeatureCollection (parks of at least 22 pixels) | 08-6 | OpenStreetMap `leisure=park` |
| Region rasters for statistics (`STATS/ecoregions_raster`, `provinces_raster`, `departments_raster`) | Image, integer id per region | 08-7 | rasterized `FAO/GAUL/2015/level1` / `level2` |
| Landsat 4, 5, 7, 8 and 9 Collection 2 (SR and T1) | public in GEE | 02 | — |

## MapBiomas Argentina regional settings

The scripts ship with the values used for Argentina as an example:

- **Sample counts per ecoregion** (`targetNoUrbano`, `targetUrbano` in 01-3, 01-4 and 02).
- **Thresholds per ecoregion and period** (`UMBRALES_POR_PERIODO`, `CRITERIO_ELEGIDO` in 04-1).
- **Patagonia rules** (`ecorregionesPatagonicas100`, `ecorregionesPatagonicasParciales` in 03-1).
- **Priorities between ecoregions** and cities with exceptions (05-1).

For another region, replace those tables with your own.

## Scope

- The hand-drawn samples and polygons of the team are not included: the imports of `02-1` and `02-2` are empty.
- The final urban map is the output of `06-6`. MapBiomas Argentina publishes it as Urban Areas Collection 2.
- Non-urban samples come from MapBiomas Argentina Collection 2 (1985–2024). `08-5` needs a land cover map that includes 2025; MapBiomas Argentina used Collection 3.
