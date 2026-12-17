// ============================================================
// MapBiomas Argentina · Urban | Script 06-3 — Temporal filter TF2 (smoothing)
// ============================================================
//
// DESCRIPTION:
//   Removes urban pixels without support in the following years: >=2 of 4
//   (t..t+3); 2023-2024 use t-2..t+1; 2025 needs >=1 of 3 (t-2..t).
//
// METHODOLOGY (on the binary urban mask, value 24 -> 1):
//   Reads TF1 and applies TF2 (smoothing). REMOVES urban.
//     middle [1985-2022]: cur + 3 next, >=2/4
//     penult [2023,2024]: -2,-1,cur,+1, >=2/4
//     last   [2025]:      -2,-1,cur, >=1/3
//
// INPUT:
//   - CLASSIFICATION/FILTERS/urban_TF1_r1_1985_2025_v2 (06-2).
//   - ANCILLARY_DATA/country_boundary.
//
// OUTPUT:
//   - CLASSIFICATION/FILTERS/urban_TF2_r1_1985_2025_v2 (41 bands, 24/0).
//
// PREVIOUS STEP: 06-2-TF1_consistency.js
// NEXT STEP:     06-4-TF3_gap_filling.js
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
// filter chain (06-4 reads urban_TF2_r1_1985_2025_v2).
var config = {
  // 🔁 REPLACE: input asset = output of the previous step in your folder.
  input_asset:  'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF1_r1_1985_2025_v2',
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
// SECTION 4 — TEMPORAL FILTER TF2
// ============================================================
var applyTF2 = function(m){
  return ee.Image.cat(YEARS.map(function(year){
    var cur = sel(m, year), pass;
    if (year <= END - 3) pass = cur.add(sel(m,year+1)).add(sel(m,year+2)).add(sel(m,year+3)).gte(2);
    else if (year <= END - 1) pass = sel(m,year-2).add(sel(m,year-1)).add(cur).add(sel(m,year+1)).gte(2);
    else pass = sel(m,year-2).add(sel(m,year-1)).add(cur).gte(1);
    return pass.multiply(cur).rename(bn(year));
  }));
};

var tf2 = applyTF2(input);

// ============================================================
// SECTION 5 — EXPORT
// ============================================================
var exportAsset = function(binImg, name){
  var out = binImg.multiply(URBAN).toByte().set({
    'collection_id':'2','version':config.output_version,'territory':'ARGENTINA',
    'theme':'Urban Area','source':'MapBiomas Argentina','filter_type':'TF2',
    'years':'1985-2025','n_bands':YEARS.length,'urban_value':URBAN,'spatial_version':'r1'});
  // 🔁 REPLACE (via Section 1): assetId uses config.output_path;
  // region = bounding box of config.pais_asset (Section 2).
  Export.image.toAsset({ image: out, description: name, assetId: config.output_path + name,
    region: region, scale: config.scale, maxPixels: config.maxPixels, pyramidingPolicy: {'.default':'mode'} });
};
exportAsset(tf2, 'urban_TF2_r1_1985_2025_v2');
