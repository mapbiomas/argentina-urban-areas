// ============================================================
// MapBiomas Argentina · Urban | Script 08-7 — Intra-urban vegetation area statistics
// ============================================================
//
// DESCRIPTION:
//   Area (ha) per class and year of the national intra-urban vegetation
//   image (08-6, classes 240-248) and of the urban class (24) of the final
//   map, at four aggregation levels: country, ecoregion, province and
//   department. Four CSV files to Google Drive.
//
// METHODOLOGY:
//   1. For each year: stack pixel area (ha), class and region id.
//   2. reduceRegion with a double-grouped sum (by class, then by region):
//      one pass over the raster per year and level.
//   3. Rows in long format: nivel_id, year, clase, area_ha. For the urban
//      map only class 24 is kept.
//
// INPUT:
//   - MODULE/URBANVEG/VEGINTRAURB_ARG_1985_2025_v4 (08-6).
//   - Final urban map (06-6).
//   - Region rasters (integer id per pixel): ecoregions, provinces,
//     departments.
//
// OUTPUT (Google Drive, CSV):
//   - VEG_stats_pais, VEG_stats_ecorregion, VEG_stats_provincia,
//     VEG_stats_departamento. The department table is the heaviest
//     (~900 000 rows) and can take several hours.
//
// PREVIOUS STEP: 08-6-intraurban_vegetation_integration.js
// NEXT STEP:     — (end of the derived products)
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
var YEARS = [];
for (var y = 1985; y <= 2025; y++) YEARS.push(y);

var escala = 30;

// Urban class (final map)
var CLASE_URBANA = 24;

// Intra-urban vegetation classes (08-6)
var CLASES_VEG = [240, 241, 242, 243, 244, 245, 246, 247, 248];

// CSV columns
var SELECTORS = ['nivel_id', 'year', 'clase', 'area_ha'];


// ============================================================
// SECTION 2 — STUDY AREA (REGION RASTERS)
// ============================================================
// 🔁 REPLACE: Folder with the region rasters (one integer id per region).
// Public alternative: rasterize FAO/GAUL/2015/level1 and level2 (ADM1_CODE,
// ADM2_CODE) for provinces and departments.
var ANCILLARY = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/STATS/';

var ASSET_ECO   = ANCILLARY + 'ecoregions_raster';
var ASSET_PROV  = ANCILLARY + 'provinces_raster';
var ASSET_DEPTO = ANCILLARY + 'departments_raster';

var ecoR   = ee.Image(ASSET_ECO).rename('region');
var provR  = ee.Image(ASSET_PROV).rename('region');
var deptoR = ee.Image(ASSET_DEPTO).rename('region');


// ============================================================
// SECTION 3 — INPUT DATA (INTRA-URBAN VEGETATION AND FINAL URBAN MAP)
// ============================================================
// 🔁 REPLACE: Root of your urban asset tree (see docs/assets.md).
var URBAN_BASE = 'projects/YOUR-PROJECT/assets/URBAN/';

var ASSET_VEG   = URBAN_BASE + 'MODULE/URBANVEG/VEGINTRAURB_ARG_1985_2025_v4';
var ASSET_URBAN = URBAN_BASE + 'CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2';

var veg   = ee.Image(ASSET_VEG);
var urban = ee.Image(ASSET_URBAN);

// Country level: a constant image as a single region
var paisR = ee.Image.constant(1).rename('region')
              .selfMask().clip(veg.geometry());


// ============================================================
// SECTION 4 — GENERIC REDUCER
// ============================================================
// Returns a FeatureCollection of rows (nivel_id, year, clase, area_ha),
// grouping by region and class at the same time.
function statsLevel(classifImg, regionImg, year, clasesList) {
  var band = classifImg.select('classification_' + year);
  var pixelHa = ee.Image.pixelArea().divide(1e4);

  // Bands: area, class, region
  var stacked = pixelHa.rename('area')
    .addBands(band.rename('clase'))
    .addBands(regionImg);

  // Sum of area, grouped by class, then by region (nested list)
  var reducer = ee.Reducer.sum()
    .group({groupField: 1, groupName: 'clase'})
    .group({groupField: 2, groupName: 'region'});

  var stats = stacked.reduceRegion({
    reducer: reducer,
    geometry: classifImg.geometry(),
    scale: escala,
    maxPixels: 1e13,
    bestEffort: true,
    tileScale: 8
  });

  // Parse {groups: [{region, groups: [{clase, sum}, ...]}, ...]}
  var regions = ee.List(stats.get('groups'));

  var filas = regions.map(function(regItem) {
    var reg = ee.Dictionary(regItem);
    var regId = reg.get('region');
    var clases = ee.List(reg.get('groups'));

    return clases.map(function(clsItem) {
      var cls = ee.Dictionary(clsItem);
      return ee.Feature(null, {
        'nivel_id': regId,
        'year': year,
        'clase': cls.get('clase'),
        'area_ha': cls.get('sum')
      });
    });
  }).flatten();

  return ee.FeatureCollection(filas);
}


// ============================================================
// SECTION 5 — ONE COLLECTION PER LEVEL (41 YEARS × VEG + URBAN)
// ============================================================
function buildLevel(regionImg) {
  var vegFC = ee.FeatureCollection(YEARS.map(function(year) {
    return statsLevel(veg, regionImg, year, CLASES_VEG);
  })).flatten();

  var urbFC = ee.FeatureCollection(YEARS.map(function(year) {
    return statsLevel(urban, regionImg, year, [CLASE_URBANA])
      // the urban map has other classes; keep only 24
      .filter(ee.Filter.eq('clase', CLASE_URBANA));
  })).flatten();

  return vegFC.merge(urbFC);
}

var statsPais  = buildLevel(paisR);
var statsEco   = buildLevel(ecoR);
var statsProv  = buildLevel(provR);
var statsDepto = buildLevel(deptoR);


// ============================================================
// SECTION 6 — EXPORT (4 CSV files to Google Drive)
// ============================================================
// Table exports to Drive: no assetId or region to replace.
Export.table.toDrive({
  collection: statsPais,
  description: 'VEG_stats_pais',
  fileNamePrefix: 'VEG_stats_pais',
  fileFormat: 'CSV',
  selectors: SELECTORS
});

Export.table.toDrive({
  collection: statsEco,
  description: 'VEG_stats_ecorregion',
  fileNamePrefix: 'VEG_stats_ecorregion',
  fileFormat: 'CSV',
  selectors: SELECTORS
});

Export.table.toDrive({
  collection: statsProv,
  description: 'VEG_stats_provincia',
  fileNamePrefix: 'VEG_stats_provincia',
  fileFormat: 'CSV',
  selectors: SELECTORS
});

Export.table.toDrive({
  collection: statsDepto,
  description: 'VEG_stats_departamento',
  fileNamePrefix: 'VEG_stats_departamento',
  fileFormat: 'CSV',
  selectors: SELECTORS
});
