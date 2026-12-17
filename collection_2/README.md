# MapBiomas Argentina · Urban Areas · Collection 2

Google Earth Engine scripts (JavaScript, Code Editor) used by MapBiomas Argentina to map urbanized area every year from 1985 to 2025 with Landsat imagery. Urban Areas Collection 2 is the urban theme of MapBiomas Argentina Collection 3.

**Methodology document (ATBD):** [Urban Areas, Collection 2](https://argentina.mapbiomas.org/wp-content/uploads/sites/8/2026/09/ATDB-MapBiomas-Urbano-2026-1.pdf). It covers steps 01 to 06. The urban module (08), new in this collection, is described in [docs/details.md](docs/details.md).

**Method in one paragraph.** Non-urban samples come from pixels with stable land cover around towns; urban samples come from GHSL-derived points for three periods (1985, 2005, 2020). A Random Forest per ecoregion and period gives the probability (0–100) that each pixel is urban. Probabilities are smoothed over 5 years, cut with a threshold per ecoregion and period, merged into a national map with priority rules, and cleaned with spatial and temporal filters (the last one makes the series cumulative: once urban, always urban).

**Classes:** 24 urban · 0 non-urban · 27 not observed. Steps 02–03 hold probabilities (0–100). Module (08): urbanization period 0–9, HAND 142–146, slope 132–135, intra-urban vegetation 240–248. [Legend](https://argentina.mapbiomas.org/codigos-de-la-leyenda/)

## How it was run

Classification steps work on **ecoregions** chosen in `listEcoregions` (Section 1). MapBiomas Argentina used the 16 ecoregions of the country, with Pampa processed in three parts (Pampa1, Pampa2 and Pampa3). Each step exports assets that the next one reads, so wait for the tasks to finish before moving on.

| Step | Script | How it was run |
|---|---|---|
| 01-1 → 01-4 | `workflow/01-samples/` | Once for the whole country, in order: stable classes map, stable points, non-urban samples, urban samples (three periods). |
| 02-1 | `workflow/02-classification/02-1-complementary_samples_test.js` | Optional, interactive, no export. For an ecoregion where the model failed, draw `ComplUrbano` / `ComplNoUrbano` polygons and check one year. |
| 02-2 | `workflow/02-classification/02-2-export_probabilities.js` | **Once per ecoregion and period**: set `PERIODO_ELEGIDO` (1985, 2005, 2020) and `LISTA_ANOS` (1985–2004, 2005–2019, 2020–2025). Fully Patagonian ecoregions skipped 1987–1996. Paste the 02-1 polygons first, if any. |
| 03-1 | `workflow/03-harmonization/03-1-temporal_harmonization.js` | Once per ecoregion (or several in the list), after its three periods are exported. |
| 04-1 | `workflow/04-thresholds/04-1-threshold_binarization.js` | Once; exports every ecoregion in the threshold table. |
| 05-1 | `workflow/05-integration/05-1-national_integration.js` | Once, when every ecoregion is done. |
| 06-1 | `workflow/06-filters/06-1-spatial_filter.js` | Once. |
| 06-2 → 06-5 | `workflow/06-filters/` | Once each, in order: TF1 consistency, TF2 smoothing, TF3 gap filling, TF4 cumulative. |
| 06-6 | `workflow/06-filters/06-6-renabap_mask.js` | Once. Valid-area mask keeping RENABAP neighbourhoods: **final map**. |
| 07-1 | `workflow/07-statistics/07-1-urban_area.js` | Once. Urban area per year by ecoregion and city (CSV to Drive). |
| 08-1 → 08-3 | `module/` | Once each, from the final map: urbanization period (5-year classes), HAND classes and slope classes inside the urban area. |
| 08-4 → 08-5 | `module/` | **Once per ecoregion** (`ECO_NAME`), in order: intra-urban holes (vector), then intra-urban vegetation (classes 240–248). |
| 08-6 → 08-7 | `module/` | Once, when every ecoregion is done: national integration of intra-urban vegetation, then area statistics (CSV to Drive). |

Sample sizes, thresholds, Patagonia rules and integration priorities used for Argentina are already set in the scripts; see [docs/details.md](docs/details.md).

## Getting started

1. Copy the `workflow/` and `module/` folders into a GEE repository and replace `users/YOUR-GEE-USERNAME/YOUR-REPO` in the `require()` calls (also inside `workflow/auxiliary/mosaic_production.js`).
2. Search for `🔁 REPLACE`: every asset path, export `assetId` and `region` you need to change is marked, with the expected format and a public alternative when there is one. Keep `projects/YOUR-PROJECT/assets/URBAN/...` consistent so each step finds the previous output ([docs/assets.md](docs/assets.md)).
3. Prepare the inputs: ecoregions (name in `LEVEL_2`), search area and urban envelope around towns, an annual land-cover map (public MapBiomas Argentina collection), GHSL-derived urban candidate points, valid-area mask and country boundary.
4. Replace the Argentine tables (sample targets, thresholds, priorities) with your own if you work elsewhere.
5. For the module stage (08) you also need a DEM, urban parks polygons and region rasters for the statistics ([docs/details.md](docs/details.md)).

Every script has the same layout: a header (description, method, inputs, output, previous / next step), then **Section 1** configuration, **2** study area, **3** input data, the processing sections, and **Export** at the end. Only `02-1` keeps map layers, because it is a visual tool.

## More information

- [docs/assets.md](docs/assets.md): asset folders, what each step reads and writes, expected input formats.
- [docs/details.md](docs/details.md): what each step is for, input data and public alternatives, regional settings and scope.

## Credits

**Authors:** Luna Schteingart, Sofia Sarrailhé and Gonzalo Dieguez. MapBiomas Argentina, Urban cross-cutting theme. The auxiliary scripts and part of the filters derive from the MapBiomas Brazil urban scripts.

## License

Copyright (c) 2026 Luna Schteingart, Sofia Sarrailhé and Gonzalo Dieguez.

Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/): you may share and adapt the scripts for any purpose, giving credit to the authors and indicating changes. See [LICENSE](LICENSE).

## How to cite

**Scripts.** Luna Schteingart, Sofia Sarrailhé and Gonzalo Dieguez (2026). *MapBiomas Argentina · Urban Areas, Collection 2: Google Earth Engine scripts*. MapBiomas Argentina. CC BY 4.0.

**Data.** The maps produced with these scripts are published by MapBiomas under a different license, [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). When you use them, cite them as:

> MapBiomas – Argentina Collection 3 of the Land Cover and Land Use Map Series (urban theme), accessed on [date] through the link: [link]

In Spanish:

> MapBiomas – Colección 3 de la Serie de Mapas de Cobertura y Uso del Suelo de Argentina (tema urbano), consultada el [fecha] a través del enlace: [enlace]
