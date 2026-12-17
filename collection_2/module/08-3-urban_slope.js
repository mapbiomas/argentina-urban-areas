// ============================================================
// MapBiomas Argentina · Urban | Script 08-3 — Terrain slope classes in urban areas
// ============================================================
//
// DESCRIPTION:
//   Computes terrain slope (%) from a digital elevation model, classifies it
//   into four classes and keeps it only where each year's final map is
//   urban. One band per year, clipped to the search area.
//
// METHODOLOGY:
//   1. DEM: ANADEM v1 (no-data value -9999 masked).
//   2. Slope in degrees (ee.Terrain.slope) converted to percent: tan(rad)*100.
//   3. Classes: 132: <= 10 %   133: 10-20 %   134: 20-30 %   135: > 30 %
//   4. For each year 1985-2025, the classes are masked to the urban pixels
//      (class 24) of that year; bands stacked and clipped to the search area.
//
// INPUT:
//   - ANADEM v1 DEM (projects/et-brasil/assets/anadem/v1).
//   - Final urban map (06-6), bands classification_1985 ... classification_2025.
//   - Search area (FeatureCollection of polygons).
//
// OUTPUT:
//   - MODULE/urban_slope_argentina_1985_2025_v1: bands classification_1985
//     ... classification_2025, values 132-135 (masked outside urban), byte.
//
// NOTE: to export only part of the country, draw a geometry import named
//   `geometry`; if there is none, the whole search area is exported.
//
// PREVIOUS STEP: 06-6-renabap_mask.js
// NEXT STEP:     — (derived product)
//
// AUTHORS: Adapted for Argentina from the MapBiomas Brazil urban slope script.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
var startYear = 1985;
var endYear = 2025;

// Image metadata (version is also used in the output name)
var metadata = {
  'collection_id': 2,
  'data_type': 'annual',
  'source': 'MAPBIOMAS-ARGENTINA',
  'band_format': 'classification_{year}',
  'version': 1,
  'territory': 'ARGENTINA',
};


// ============================================================
// SECTION 2 — STUDY AREA (SEARCH AREA)
// ============================================================
// 🔁 REPLACE: Search area (FeatureCollection of polygons), the same one used
// in 02. See docs/assets.md.
var areaBusqueda = ee.FeatureCollection('projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/search_area');


// ============================================================
// SECTION 3 — INPUT DATA (DEM AND FINAL URBAN MAP)
// ============================================================
// 🔁 REPLACE (optional): DEM. ANADEM v1 (South America, 30 m) was used.
// Public alternatives: ee.Image('USGS/SRTMGL1_003') or
// ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic()
// (remove the -9999 mask line if the DEM has no such value).
var anadem = ee.Image('projects/et-brasil/assets/anadem/v1');
anadem = anadem.updateMask(anadem.neq(-9999));

// 🔁 REPLACE: Final urban map exported by 06-6 (class 24 = urban). Public
// alternative: the urban class of the MapBiomas Argentina collection.
var mapbiomas = ee.Image('projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2');


// ============================================================
// SECTION 4 — SLOPE (%) AND CLASSES
// ============================================================
var slopeDeg = ee.Terrain.slope(anadem);
var slopeRad = slopeDeg.multiply(ee.Number(Math.PI).divide(180));
var slopePercent = slopeRad.tan().multiply(100);

// Sequential reclassification (each step overwrites the previous one)
var slope = ee.Image(0)
  .where(slopePercent.lte(10), 132)
  .where(slopePercent.gt(10), 133)
  .where(slopePercent.gt(20), 134)
  .where(slopePercent.gt(30), 135)
  .rename('classification')
  .toByte();


// ============================================================
// SECTION 5 — ANNUAL URBAN MASK AND MULTIBAND IMAGE
// ============================================================
// Slope classes inside the urban area of one year
function overlayLayers(year) {
  var urbanBand = mapbiomas.select('classification_' + year);
  var urbanMask = urbanBand.eq(24);

  var imgIntegrated = slope
    .updateMask(urbanMask)
    .toByte()
    .rename('classification_' + year);

  return imgIntegrated;
}

var imageList = [];
var bandNames = [];
var yearsList = [];

for (var y = startYear; y <= endYear; y++) {
  var imgYear = overlayLayers(y);
  imageList.push(imgYear);
  bandNames.push('classification_' + y);
  yearsList.push(y.toString());
}

var finalImg = ee.ImageCollection(imageList).toBands();
finalImg = finalImg.rename(bandNames).clip(areaBusqueda);

finalImg = finalImg.set(metadata).toByte();


// ============================================================
// SECTION 6 — EXPORT
// ============================================================
var description = 'urban_slope_argentina_1985_2025_v' + metadata.version;

Export.image.toAsset({
  image: finalImg,
  description: description,
  // 🔁 REPLACE: Update assetId to your own GEE asset folder.
  assetId: 'projects/YOUR-PROJECT/assets/URBAN/MODULE/' + description,
  // 🔁 REPLACE (via Section 2): region = `geometry` import if drawn,
  // otherwise the search area.
  region: typeof geometry !== 'undefined' ? geometry : areaBusqueda.geometry(),
  scale: 30,
  maxPixels: 1e13
});
