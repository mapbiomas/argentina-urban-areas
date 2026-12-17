// ============================================================
// MapBiomas Argentina · Urban | Script 08-2 — Height above the nearest drainage (HAND) in urban areas
// ============================================================
//
// DESCRIPTION:
//   Classifies the global HAND model (height above the nearest drainage,
//   a proxy for flood exposure) into five classes and keeps it only where
//   each year's final map is urban. One band per year.
//
// METHODOLOGY:
//   1. HAND (global, 30 m) reclassified:
//        142: 0-1 m   143: 1-2 m   144: 2-3 m   145: 3-6 m   146: > 6 m
//   2. For each year 1985-2025, the HAND classes are masked to the urban
//      pixels (class 24) of that year.
//   3. The annual bands are stacked into one image.
//
// INPUT:
//   - Global HAND, users/gena/global-hand/hand-100 (public in GEE).
//   - Final urban map (06-6), bands classification_1985 ... classification_2025.
//
// OUTPUT:
//   - MODULE/hand_urban_1985_2025: bands classification_1985 ...
//     classification_2025, values 142-146 (masked outside urban), byte.
//
// PREVIOUS STEP: 06-6-renabap_mask.js
// NEXT STEP:     — (derived product)
//
// AUTHORS: Adapted for Argentina from the MapBiomas Brazil urban HAND script.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// Years to process (1985 to 2025)
var years = [];
for (var i = 1985; i <= 2025; i++) {
  years.push(i);
}

// Image metadata
var metadata = {
  'collection_id': 2,
  'data_type': 'annual',
  'source': 'MAPBIOMAS',
  'band_format': 'classification_{year}',
  'version': 1,
  'territory': 'Argentina',
};

// 🔁 REPLACE: Output asset in your own asset tree (see docs/assets.md).
var assetDestination = 'projects/YOUR-PROJECT/assets/URBAN/MODULE/hand_urban_1985_2025';


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// The study area is the footprint of the final urban map (Section 3): the
// export region is mapbiomas_urbano.geometry().


// ============================================================
// SECTION 3 — INPUT DATA (HAND AND FINAL URBAN MAP)
// ============================================================
// Global HAND (public). Values in metres above the nearest drainage.
var hand30_100 = ee.ImageCollection("users/gena/global-hand/hand-100");

// 🔁 REPLACE: Final urban map exported by 06-6 (class 24 = urban). Public
// alternative: the urban class of the MapBiomas Argentina collection.
var mapbiomas_urbano = ee.Image('projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2');


// ============================================================
// SECTION 4 — HAND CLASSES
// ============================================================
var handImage = hand30_100.mosaic();

// 142: 0-1 m  |  143: 1-2 m  |  144: 2-3 m  |  145: 3-6 m  |  146: > 6 m
var handClassified = ee.Image(0)
    .where(handImage.gte(0).and(handImage.lte(1)), 142)
    .where(handImage.gte(1).and(handImage.lte(2)), 143)
    .where(handImage.gte(2).and(handImage.lte(3)), 144)
    .where(handImage.gt(3).and(handImage.lte(6)), 145)
    .where(handImage.gt(6), 146)
    .rename('classification')
    .toByte();


// ============================================================
// SECTION 5 — ANNUAL URBAN MASK AND MULTIBAND IMAGE
// ============================================================
// HAND classes inside the urban area of one year
function overlaySetCens(year) {
  var urbanoMask = mapbiomas_urbano.select('classification_' + year).eq(24);

  var imgIntegrated = handClassified
      .updateMask(urbanoMask)
      .rename('classification_' + year)
      .toByte();

  return imgIntegrated;
}

var imagesList = years.map(overlaySetCens);
var img = ee.Image.cat(imagesList).toByte();

img = img.set(metadata);


// ============================================================
// SECTION 6 — EXPORT
// ============================================================
Export.image.toAsset({
  image: img,
  description: 'HAND_Urban_1985_2025',
  // 🔁 REPLACE (via Section 1): assetId = assetDestination, your own folder.
  assetId: assetDestination,
  pyramidingPolicy: {
    '.default': 'mode'
  },
  scale: 30,
  // 🔁 REPLACE (via Section 3): region = footprint of the final urban map.
  region: mapbiomas_urbano.geometry(),
  maxPixels: 1e13
});
