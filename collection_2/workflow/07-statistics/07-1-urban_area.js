// ============================================================
// MapBiomas Argentina · Urban | Script 07-1 — Urban area per year by ecoregion and city
// ============================================================
//
// DESCRIPTION:
//   Computes urban area (km2, geodesic pixel area) per year 1985-2025 for every
//   ecoregion and every city polygon from the final map (one column per asset in
//   config.tf_assets) and exports two long-format CSV files to Google Drive.
//
// METHODOLOGY:
//   1. For each asset in config.tf_assets and each year, build an urban-area
//      band: (classification == 24) x pixel area (km2).
//   2. reduceRegions (sum) over the ecoregions and over the cities, one
//      pass per year; add the 'year' property (long format).
//   3. Export two CSV tables to Google Drive.
//
// INPUT:
//   - CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2 (06-6).
//   - AUXILIARY_DATA/VECTOR/ecoregions (LEVEL_2) and AUXILIARY_DATA/VECTOR/capital_cities (NOMGL).
//
// OUTPUT:
//   - Drive/Urban_Stats/urban_area_final_by_ecoregion_1985_2025.csv
//   - Drive/Urban_Stats/urban_area_final_by_city_1985_2025.csv
//
// PREVIOUS STEP: 06-6-renabap_mask.js
// NEXT STEP:     none — final output
//
// AUTHORS: Luna Schteingart.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// The config object also holds the input map (Section 3) and the
// ecoregion / city polygons (Section 2).
var config = {
  // One column per asset (final map from 06-6). Add others to compare.
  // 🔁 REPLACE: final map of 06-6 in your asset folder.
  tf_assets: {
    r1_TF4masked: 'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2',
  },
  // 🔁 REPLACE: Ecoregions (FeatureCollection of polygons), same as in 01-3.
  ecorreg_asset: 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions',
  // 🔁 REPLACE: City polygons for the statistics (FeatureCollection; name in
  // city_name_field). Any city or municipality layer works.
  cities_asset:  'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/capital_cities',

  // Name fields: adjust them to the property names of your layers
  ecorreg_name_field: 'LEVEL_2',
  city_name_field:    'NOMGL',

  start_year:  1985,
  end_year:    2025,
  urban_value: 24,
  scale:       30,
  tile_scale:  4,    // low value is enough: images are materialized

  // 🔁 REPLACE: Google Drive folder for the CSV tables. Export.table.toDrive
  // is the only export option here (tables, not assets).
  drive_folder: 'Urban_Stats',
};

// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS AND CITIES)
// ============================================================
var ecorreg = ee.FeatureCollection(config.ecorreg_asset);
var cities  = ee.FeatureCollection(config.cities_asset);


// ============================================================
// SECTION 3 — INPUT DATA: FINAL MAP (06-6)
// ============================================================
var START = config.start_year, END = config.end_year, URBAN = config.urban_value;
var YEARS = [];
for (var y = START; y <= END; y++) YEARS.push(y);
var bn = function(year) { return 'classification_' + year; };

var KEYS = Object.keys(config.tf_assets);
var img = {};
KEYS.forEach(function(k) { img[k] = ee.Image(config.tf_assets[k]); });

var pixelAreaKm2 = ee.Image.pixelArea().divide(1e6);

// Urban area band (km²) for one asset key and one year
var areaBand = function(key, year, outName) {
  return img[key].select(bn(year)).eq(URBAN)
    .multiply(pixelAreaKm2).rename(outName);
};

var areaBandsForYear = function(year) {
  return ee.Image.cat(KEYS.map(function(k) {
    return areaBand(k, year, k);
  }));
};

// ============================================================
// SECTION 4 — URBAN AREA PER FEATURE AND YEAR (long format)
// ============================================================
var buildStatsFC = function(fc) {
  var perYear = YEARS.map(function(year) {
    return areaBandsForYear(year).reduceRegions({
      collection: fc,
      reducer:    ee.Reducer.sum(),
      scale:      config.scale,
      tileScale:  config.tile_scale,
    }).map(function(f) { return f.set('year', year); });
  });
  return ee.FeatureCollection(perYear).flatten();
};

var statsEcorreg = buildStatsFC(ecorreg);
var statsCities  = buildStatsFC(cities);

var selectorsEco  = [config.ecorreg_name_field, 'year'].concat(KEYS);
var selectorsCity = [config.city_name_field,    'year'].concat(KEYS);

// ============================================================
// SECTION 5 — EXPORT (CSV to Google Drive)
// ============================================================
Export.table.toDrive({
  collection:  statsEcorreg,
  description: 'urban_area_final_by_ecoregion_1985_2025',
  folder:      config.drive_folder,
  fileFormat:  'CSV',
  selectors:   selectorsEco,
});

Export.table.toDrive({
  collection:  statsCities,
  description: 'urban_area_final_by_city_1985_2025',
  folder:      config.drive_folder,
  fileFormat:  'CSV',
  selectors:   selectorsCity,
});

