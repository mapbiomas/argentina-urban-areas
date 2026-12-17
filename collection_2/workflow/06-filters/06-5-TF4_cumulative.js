// ============================================================
// MapBiomas Argentina · Urban | Script 06-5 — Temporal filter TF4 (cumulative)
// ============================================================
//
// DESCRIPTION:
//   Makes the series monotonic: once a pixel is urban it stays urban in every
//   following year (running maximum from 1985 to 2025). This is the
//   irreversibility rule of the ATBD. The first year has no previous year to
//   support it, so it is validated against the following one.
//
// METHODOLOGY (on the binary urban mask, value 24 -> 1):
//   Reads TF3 and applies TF4 (cumulative).
//     first [1985]:      urban only if 1986 is also urban in TF3
//     rest  [1986-2025]: urban if urban in that year or in any previous year
//
// INPUT:
//   - CLASSIFICATION/FILTERS/urban_TF3_r1_1985_2025_v2 (06-4).
//   - ANCILLARY_DATA/country_boundary.
//
// OUTPUT:
//   - CLASSIFICATION/FILTERS/urban_TF4_r1_1985_2025_v2 (41 bands, 24/0).
//
// PREVIOUS STEP: 06-4-TF3_gap_filling.js
// NEXT STEP:     06-6-renabap_mask.js
//
// AUTHORS: MapBiomas Argentina Urban team.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// The config object also holds the input asset (Section 3) and the
// boundary used as study area (Section 2).
// output_version and the year range must stay consistent across the
// filter chain (06-6 reads urban_TF4_r1_1985_2025_v2).
var config = {
  // 🔁 REPLACE: input asset = output of the previous step in your folder.
  input_asset:  'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF3_r1_1985_2025_v2',
  // 🔁 REPLACE: output folder (FILTERS/) in your own asset tree.
  output_path:  'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/',
  // 🔁 REPLACE: country boundary (FeatureCollection), used as export region.
  // Public alternative: FAO/GAUL/2015/level0 filtered to your country.
  pais_asset:   'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary',
  output_version: '2',
  start_year: 1985, end_year: 2025, urban_value: 24,
  scale: 30, maxPixels: 1e13,
};


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// Export region: bounding box of the country boundary (config.pais_asset).
var region = ee.FeatureCollection(config.pais_asset).geometry().bounds();


// ============================================================
// SECTION 3 — INPUT DATA AND BAND HELPERS
// ============================================================
var START = config.start_year, END = config.end_year, URBAN = config.urban_value;
var YEARS = []; for (var y = START; y <= END; y++) YEARS.push(y);
var bn = function(year){ return 'classification_' + year; };
var sel = function(m, year){ if (year<START||year>END) return ee.Image(0).rename(bn(year)); return m.select(bn(year)); };
var toBinary = function(img){ return ee.Image.cat(YEARS.map(function(year){ return img.select(bn(year)).eq(URBAN).rename(bn(year)); })); };

// Input of this step, as a binary stack (1 = urban, 0 = other)
var input = toBinary(ee.Image(config.input_asset));


// ============================================================
// SECTION 4 — TEMPORAL FILTER TF4
// ============================================================
var applyTF4 = function(m){
  var cum = null;
  var out = YEARS.map(function(year){
    var cur = sel(m, year);
    cum = (cum === null) ? cur : cum.max(cur);   // once urban, always urban
    return cum.rename(bn(year));
  });
  // First-year validation: urban in 1985 but not in 1986 -> 0. Only the 1985
  // band changes; the following years keep the accumulated value.
  var first = sel(m, START);
  var next  = sel(m, START + 1);
  out[0] = first.where(first.eq(1).and(next.eq(0)), 0).rename(bn(START));
  return ee.Image.cat(out);
};

var tf4 = applyTF4(input);

// ============================================================
// SECTION 5 — EXPORT
// ============================================================
var exportAsset = function(binImg, name){
  var out = binImg.multiply(URBAN).toByte().set({
    'collection_id':'2','version':config.output_version,'territory':'ARGENTINA',
    'theme':'Urban Area','source':'MapBiomas Argentina','filter_type':'TF4',
    'years':'1985-2025','n_bands':YEARS.length,'urban_value':URBAN,'spatial_version':'r1'});
  // 🔁 REPLACE (via Section 1): assetId uses config.output_path;
  // region = bounding box of config.pais_asset (Section 2).
  Export.image.toAsset({ image: out, description: name, assetId: config.output_path + name,
    region: region, scale: config.scale, maxPixels: config.maxPixels, pyramidingPolicy: {'.default':'mode'} });
};
exportAsset(tf4, 'urban_TF4_r1_1985_2025_v2');
