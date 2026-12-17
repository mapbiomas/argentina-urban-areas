// ============================================================
// MapBiomas Argentina · Urban | Script 08-1 — Urbanization period (5-year classes)
// ============================================================
//
// DESCRIPTION:
//   Derives from the final annual urban map the period in which each pixel
//   became urban for the first time, in 5-year classes. Single-band image.
//
// METHODOLOGY:
//   1. For every year, urban pixels (class 24) take the value of the year and
//      the rest take 3000 (a value larger than any year).
//   2. The minimum over all years gives the first year the pixel was urban
//      (3000 = never urban).
//   3. That year is remapped to the period classes:
//        0 never urbanized   1 urban in 1985   2 1986-1990   3 1991-1995
//        4 1996-2000   5 2001-2005   6 2006-2010   7 2011-2015
//        8 2016-2020   9 2021-2025
//   Because the final map is cumulative (TF4), the first urban year is also
//   the year urbanization started.
//
// INPUT:
//   - Final urban map (06-6), bands classification_1985 ... classification_2025.
//   - Country boundary (export region).
//
// OUTPUT:
//   - MODULE/AUperPeriod_05years_v1: band "classification", values 0-9, int8.
//
// PREVIOUS STEP: 06-6-renabap_mask.js
// NEXT STEP:     — (derived product)
//
// AUTHORS: Adapted for Argentina from the MapBiomas Brazil urban script.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// Collection and version, stored as image metadata
var Col = "2";
var version = "v1";

// Legend stored in the image metadata
var desc = "AU per period (5 years), legend: "+
  "0= non urbanized; 1= urbanized in 1985; 2= urbanized between 1986 and 1990; "+
  "3= urbanized between 1991 and 1995; 4= urbanized between 1996 and 2000; 5=urbanized between 2001 and 2005"+
  "6= urbanized between 2006 and 2010; 7= urbanized between 2011 and 2015; 8=urbanized between 2016 and 2020"+
  "9=urbanized between 2021 and 2025"
  ;
var asset_name = "AUperPeriod_05years_"+version;

// 🔁 REPLACE: Output folder in your own asset tree (see docs/assets.md).
var folder_output = 'projects/YOUR-PROJECT/assets/URBAN/MODULE/';

var esc = 30;

// Years of the final map
var list_years = ee.List.sequence(1985,2025,1).getInfo();


// ============================================================
// SECTION 2 — STUDY AREA (COUNTRY BOUNDARY)
// ============================================================
// 🔁 REPLACE: Country boundary (FeatureCollection of polygons). Public
// alternative: ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina')).
var vector = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary'
);

// Country geometry used as export region
var bbox = vector.geometry();


// ============================================================
// SECTION 3 — INPUT DATA: FINAL URBAN MAP
// ============================================================
// 🔁 REPLACE: Final urban map exported by 06-6 (class 24 = urban). Public
// alternative: the urban class of the MapBiomas Argentina collection.
var C3 = ee.Image("projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2");


// ============================================================
// SECTION 4 — FIRST URBAN YEAR AND 5-YEAR PERIODS
// ============================================================
// One band per year: the year where urban, 3000 elsewhere
var C3_urb_years = ee.Image([]);

list_years.forEach(function(year) {
  var C3_urb_year = C3.select("classification_"+year)
    .eq(24).unmask()
    .remap([0,1], [3000, year])
    .rename("classification_"+year);
  C3_urb_years = C3_urb_years.addBands(C3_urb_year);
});

// First year the pixel was urban
var C3_urb_years_min = C3_urb_years.reduce(ee.Reducer.min());

// First year → period class (3000 = never urban → 0)
var C3_urb_periodo_5anos = C3_urb_years_min.remap(
  [1985,
   1986, 1987, 1988, 1989, 1990,
   1991, 1992, 1993, 1994, 1995,
   1996, 1997, 1998, 1999, 2000,
   2001, 2002, 2003, 2004, 2005,
   2006, 2007, 2008, 2009, 2010,
   2011, 2012, 2013, 2014, 2015,
   2016, 2017, 2018, 2019, 2020,
   2021, 2022, 2023, 2024, 2025,
   3000],
  [   1,
      2,    2,    2,    2,    2,
      3,    3,    3,    3,    3,
      4,    4,    4,    4,    4,
      5,    5,    5,    5,    5,
      6,    6,    6,    6,    6,
      7,    7,    7,    7,    7,
      8,    8,    8,    8,    8,
      9,    9,    9,    9,    9,
      0]
   ).rename('classification');

// Metadata
C3_urb_periodo_5anos = C3_urb_periodo_5anos
    .set('territory', 'ARGENTINA')
    .set('theme', 'Urban Area')
    .set('source', 'GT URBANO')
    .set('collection_id', Col)
    .set('version', version)
    .set("description", desc)
  ;


// ============================================================
// SECTION 5 — EXPORT
// ============================================================
// Export helper (int8, mode pyramiding)
var export2col = function(IMAGE, ASSET_PATH, ASSET_NAME, ROI, ESC){
  Export.image.toAsset({
      "image": IMAGE.toInt8(),
      "description": ASSET_NAME,
      // 🔁 REPLACE (via Section 1): assetId uses folder_output, your own folder.
      "assetId": ASSET_PATH + ASSET_NAME,
      // 🔁 REPLACE (via Section 2): region = country boundary.
      "region": ROI,
      "scale": ESC,
      "pyramidingPolicy": {'.default': 'mode'},
      "maxPixels": 1e13
  });
};

export2col(C3_urb_periodo_5anos, folder_output, asset_name, bbox, esc);
