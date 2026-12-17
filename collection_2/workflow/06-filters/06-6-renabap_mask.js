// ============================================================
// MapBiomas Argentina · Urban | Script 06-6 — Valid-area mask with RENABAP exception (final map)
// ============================================================
//
// DESCRIPTION:
//   Sets to 0 every urban pixel of TF4 outside the valid-area mask, except inside
//   RENABAP polygons (informal settlements registry of Argentina), which are
//   always kept. Effective mask = (mask == 1) OR (inside RENABAP).
//   The output is the final urban map.
//
// METHODOLOGY:
//   1. Effective mask = (valid-area mask == 1) OR (inside a RENABAP polygon).
//   2. Multiply every TF4 band by the effective mask: urban outside the
//      valid area is removed, except inside RENABAP neighbourhoods.
//   The mask is the same for every year, so applying it after TF4 gives the same
//   map as applying it before, which is the order in which the ATBD lists them.
//
// INPUT:
//   - CLASSIFICATION/FILTERS/urban_TF4_r1_1985_2025_v2 (06-5).
//   - AUXILIARY_DATA/RASTER/valid_area_mask (raster, 1 = area where urban is allowed).
//   - AUXILIARY_DATA/VECTOR/renabap_areas (polygons always kept).
//   - ANCILLARY_DATA/country_boundary.
//
// OUTPUT:
//   - CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2 (final map, 41 bands, 24/0).
//
// NOTES:
//   RENABAP is public: https://www.argentina.gob.ar/habitat/renabap. Outside
//   Argentina use any layer of areas that must never be removed (or an empty one).
//
// PREVIOUS STEP: 06-5-TF4_cumulative.js
// NEXT STEP:     07-1-urban_area.js
//
// AUTHORS: MapBiomas Argentina Urban team.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// The config object also holds the input assets (Section 3) and the
// boundary used as study area (Section 2).
var config = {
  // 🔁 REPLACE: TF4 output (06-5) in your asset folder.
  tf4_asset:    'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF4_r1_1985_2025_v2',
  // 🔁 REPLACE: Valid-area mask (single-band image, value mask_value = 1
  // where urban is allowed). No public equivalent; see docs/assets.md.
  mask_asset:   'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/RASTER/valid_area_mask',
  // 🔁 REPLACE: Areas never removed by the mask (FeatureCollection of
  // polygons). Argentina: RENABAP neighbourhoods (public,
  // https://www.argentina.gob.ar/habitat/renabap). Elsewhere use your own
  // layer, or an empty FeatureCollection.
  renabap_asset:'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/renabap_areas',
  // 🔁 REPLACE: output folder (FILTERS/) in your own asset tree.
  output_path:  'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/',
  // 🔁 REPLACE: country boundary (FeatureCollection), used as export region.
  // Public alternative: FAO/GAUL/2015/level0 filtered to your country.
  pais_asset:   'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary',
  output_version: '2',
  start_year: 1985, end_year: 2025,
  urban_value: 24, mask_value: 1,
  scale: 30, maxPixels: 1e13,
};

var START = config.start_year, END = config.end_year, URBAN = config.urban_value;
var YEARS = []; for (var y = START; y <= END; y++) YEARS.push(y);
var bn = function(year){ return 'classification_' + year; };


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// Export region: bounding box of the country boundary (config.pais_asset).
var region = ee.FeatureCollection(config.pais_asset).geometry().bounds();


// ============================================================
// SECTION 3 — INPUT DATA AND EFFECTIVE MASK (valid area OR RENABAP)
// ============================================================

// paint() rasterizes the RENABAP polygons; GEE resolves the projection and
// scale during the export.
var maskRaster = ee.Image(config.mask_asset);
var maskValid  = maskRaster.eq(config.mask_value).unmask(0);

var renabap    = ee.FeatureCollection(config.renabap_asset);
var renabapImg = ee.Image(0).byte().paint(renabap, 1).gt(0);   // 1 inside RENABAP

var effectiveMask = maskValid.or(renabapImg);

// ============================================================
// SECTION 4 — APPLY THE MASK TO TF4
// ============================================================
var tf4 = ee.Image(config.tf4_asset);
var tf4Masked = ee.Image.cat(YEARS.map(function(year){
  return tf4.select(bn(year)).multiply(effectiveMask).rename(bn(year));
})).toByte();

tf4Masked = tf4Masked.set({
  'collection_id':'2','version':config.output_version,'territory':'ARGENTINA',
  'theme':'Urban Area','source':'MapBiomas Argentina',
  'filter_type':'TF4_masked_renabap_exception',
  'mask_asset':config.mask_asset,'mask_value':config.mask_value,
  'renabap_asset':config.renabap_asset,'mask_applied':true,
  'exception':'renabap_kept_outside_valid_mask',
  'years':'1985-2025','n_bands':YEARS.length,'urban_value':URBAN,'spatial_version':'r1'
});

// ============================================================
// SECTION 5 — EXPORT (final map)
// ============================================================
var name = 'urban_TF4masked_r1_1985_2025_v2';
Export.image.toAsset({
  // 🔁 REPLACE (via Section 1): assetId uses config.output_path;
  // region = bounding box of config.pais_asset (Section 2).
  image: tf4Masked, description: name, assetId: config.output_path + name,
  region: region, scale: config.scale, maxPixels: config.maxPixels,
  pyramidingPolicy: {'.default':'mode'}
});
