# Workflow assets

Script paths start at `projects/YOUR-PROJECT/assets/URBAN/` and `projects/YOUR-PROJECT/assets/ANCILLARY_DATA/`. Replace `YOUR-PROJECT` with your Google Cloud project and create these folders before exporting (Assets → New → Folder). If you change a name, change it in the step that reads it too.

```
URBAN/
├── AUXILIARY_DATA/
│   ├── VECTOR/
│   │   ├── ecoregions_16          ← 16 ecoregions, for the samples (LEVEL_2)            [input]
│   │   ├── ecoregions             ← same, with Pampa split in three (LEVEL_2)           [input]
│   │   ├── search_area            ← area where classification runs                      [input]
│   │   ├── urban_envelope         ← urban envelope                                      [input]
│   │   ├── envelope_buffer_ring   ← envelope–buffer ring (property FID_Catego)          [input]
│   │   ├── overlap_cities         ← cities with priority exceptions (LEVEL_2)           [input]
│   │   ├── renabap_areas          ← polygons the mask never removes                     [input]
│   │   ├── parks                  ← urban parks (≥ 22 pixels)                           [input, 08-6]
│   │   └── capital_cities         ← cities for statistics (NOMGL)                       [input]
│   └── RASTER/
│       └── valid_area_mask        ← valid area (1 = urban allowed)                      [input]
├── SAMPLES/
│   ├── urban_candidates_1985 / 2005 / 2020         ← urban candidate points (grid_code) [input]
│   ├── urban_stable_map_national_c2_85_24_v1       ← 01-1
│   ├── urban_stable_samples_national_c2_85_24_v1   ← 01-2
│   ├── nonurban_samples_v1                         ← 01-3
│   └── urban_samples_{1985,2005,2020}              ← 01-4
├── CLASSIFICATION/
│   ├── TRIAL_CLASSIFICATION/        ← 02-2  CLASSIF_{eco}_{year}
│   ├── HARMONIZED_CLASSIFICATION/   ← 03-1  HARMONIZED_PROBA_{eco}
│   ├── PREFILTER_CLASSIFICATION/    ← 04-1  PREFILTER_URBAN_{eco}
│   │                                  05-1  urban_prefilter_integrated_mosaic
│   └── FILTERS/                     ← 06-1  urban_spatial_filter_r1_1985_2025_v2
│                                      06-2…06-5  urban_TF1/TF2/TF3/TF4_r1_1985_2025_v2
│                                      06-6  urban_TF4masked_r1_1985_2025_v2 (final map)
└── MODULE/                          ← 08-1  AUperPeriod_05years_v1
    │                                  08-2  hand_urban_1985_2025
    │                                  08-3  urban_slope_argentina_1985_2025_v1
    └── URBANVEG/                    ← 08-5  VEGINTRAURB_{eco}_v4
        │                              08-6  VEGINTRAURB_ARG_1985_2025_v4
        └── HOLES/                   ← 08-4  HOLES_GEE_{eco}_1985_2025

ANCILLARY_DATA/
├── country_boundary                 ← country boundary                                  [input]
├── lulc_collection                  ← annual land cover map (classification_YYYY)       [input]
├── patagonia_outline                ← Patagonia outline                                 [input, optional]
├── STATS/
│   └── ecoregions_raster / provinces_raster / departments_raster  ← region ids          [input, 08-7]
└── REGIONS/
    └── region_1 … region_5          ← regions used to label the stable samples          [input]
```

`{eco}` is the ecoregion name with spaces and non-ASCII characters replaced by `_` (for example `Chaco_H_medo`).

## What each step reads and writes

| Step | Reads | Writes |
|---|---|---|
| 01-1 | `lulc_collection`, `envelope_buffer_ring` | `SAMPLES/urban_stable_map_…` |
| 01-2 | `SAMPLES/urban_stable_map_…`, `REGIONS/` | `SAMPLES/urban_stable_samples_…` |
| 01-3 | `SAMPLES/urban_stable_samples_…`, `ecoregions_16` | `SAMPLES/nonurban_samples_v1` |
| 01-4 | `SAMPLES/urban_candidates_{year}`, `urban_envelope`, `ecoregions_16` | `SAMPLES/urban_samples_{year}` |
| 02-1 | samples from 01-3 and 01-4, `ecoregions`, `search_area`, Landsat | — |
| 02-2 | samples from 01-3 and 01-4, `ecoregions`, `search_area`, Landsat | `TRIAL_CLASSIFICATION/` |
| 03-1 | `TRIAL_CLASSIFICATION/`, `ecoregions`, `patagonia_outline` | `HARMONIZED_CLASSIFICATION/` |
| 04-1 | `HARMONIZED_CLASSIFICATION/`, `ecoregions` | `PREFILTER_CLASSIFICATION/PREFILTER_URBAN_{eco}` |
| 05-1 | `PREFILTER_URBAN_{eco}` of every ecoregion, `overlap_cities`, `country_boundary` | `PREFILTER_CLASSIFICATION/urban_prefilter_integrated_…` |
| 06-1 | `urban_prefilter_integrated_mosaic` | `FILTERS/urban_spatial_filter_r1_…` |
| 06-2 to 06-5 | output of the previous step | `FILTERS/urban_TF{1,2,3,4}_r1_…` |
| 06-6 | `FILTERS/urban_TF4_r1_…`, `valid_area_mask`, `renabap_areas` | `FILTERS/urban_TF4masked_r1_…` |
| 07-1 | `FILTERS/urban_TF4masked_r1_…`, `ecoregions`, `capital_cities` | CSV in Drive (`Urban_Stats/`) |
| 08-1 | final map, `country_boundary` | `MODULE/AUperPeriod_05years_v1` |
| 08-2 | final map, global HAND (public) | `MODULE/hand_urban_1985_2025` |
| 08-3 | final map, DEM, `search_area` | `MODULE/urban_slope_argentina_1985_2025_v1` |
| 08-4 | final map, `ecoregions`, `search_area` | `MODULE/URBANVEG/HOLES/HOLES_GEE_{eco}_1985_2025` |
| 08-5 | final map, `HARMONIZED_PROBA_{eco}`, holes (08-4), `lulc_collection`, `ecoregions`, `search_area` | `MODULE/URBANVEG/VEGINTRAURB_{eco}_v4` |
| 08-6 | `VEGINTRAURB_{eco}_v4` of every ecoregion, `overlap_cities`, `parks`, `country_boundary` | `MODULE/URBANVEG/VEGINTRAURB_ARG_1985_2025_v4` |
| 08-7 | `VEGINTRAURB_ARG_…_v4`, final map, `STATS/` rasters | 4 CSV in Drive (`VEG_stats_*`) |

## Expected input format

- **Ecoregions**: polygons with the name in `LEVEL_2`. Names must match the keys of each script's tables (`targetUrbano`, `UMBRALES_POR_PERIODO`, etc.). MapBiomas Argentina uses the 16 ecoregions of the country: `ecoregions_16` for the samples (01-3, 01-4) and `ecoregions`, where Pampa is split into Pampa1, Pampa2 and Pampa3, from 02 onwards.
- **Urban candidate points**: one asset per period (1985, 2005, 2020) with an integer attribute `grid_code` from 2 to 10 giving the degree of urbanization (in MapBiomas Argentina, derived from GHSL).
- **Land cover map**: multiband image `classification_1985 … classification_2024` (08-5 also needs 2025) with the MapBiomas legend. If you use another legend, adjust `fromClasses` / `toClasses` in 01-1 and the class lists (`NATURAL`, `WATER`, `NONVEG`, `ANTROPIC`) in 08-5.
- **Envelope–buffer ring**: polygons with a numeric attribute `FID_Catego` (used to rasterize the mask).
- **Valid-area mask**: single-band image; value 1 where urban is allowed.
- **All classification images** have one band per year, `classification_1985 … classification_2025`.
