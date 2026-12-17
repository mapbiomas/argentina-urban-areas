// ============================================================
// MapBiomas Argentina · Urban | Script 03-1 — Temporal harmonization of urban probability
// ============================================================
//
// DESCRIPTION:
//   Loads the annual urban-probability images of 02-2 for each selected
//   ecoregion, fills the years without good Landsat data and smooths the
//   series with a moving mean over a ±temporalWindow-year window. The
//   result is one multiband image per ecoregion (one band per year).
//
// METHODOLOGY:
//   1. Year 1985: ALWAYS replaced by 1986 (global rule, no good Landsat data).
//   2. Ecoregions fully in Patagonia: 1987-1996 are also replaced by 1986.
//   3. Ecoregions partly in Patagonia: 1987-1996 are mosaicked (1986 inside
//      the Patagonia outline, the year's own image outside).
//   4. Other ecoregions: only 1985 is replaced; every other year uses its
//      own image.
//   5. Temporal smoothing: mean of the images within ±temporalWindow years
//      (5-year window, as in the MapBiomas Brasil ATBD).
//
// INPUT:
//   - TRIAL_CLASSIFICATION/CLASSIF_{eco}_{year} (02-2), urban probability 0-100.
//   - Ecoregions (name in LEVEL_2).
//   - Patagonia outline (only needed if you use the Patagonia rules).
//
// OUTPUT:
//   - HARMONIZED_CLASSIFICATION/HARMONIZED_PROBA_{eco}: bands
//     classification_1985 ... classification_2025, probability 0-100, byte.
//
// NOTE: if your study area has no gap years, leave ecorregionesPatagonicas100
//   and ecorregionesPatagonicasParciales empty: only the 1985 -> 1986 rule
//   applies.
//
// PREVIOUS STEP: 02-2-export_probabilities.js
// NEXT STEP:     04-1-threshold_binarization.js
//
// AUTHORS: MapBiomas Argentina Urban team.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// Ecoregion(s) to process. Names must match the ecoregion asset (LEVEL_2).
// MapBiomas Argentina names: 'Altos Andes', 'Bosques Patagónicos',
// 'Campos y Malezales', 'Chaco Húmedo', 'Chaco Seco', 'Delta e Islas del
// Paraná', 'Espinal', 'Estepa Patagónica', 'Esteros del Iberá', 'Islas del
// Atlántico Sur', 'Monte de Llanuras y Mesetas', 'Monte de Sierras y
// Bolsones', 'Pampa1', 'Pampa2', 'Pampa3', 'Puna', 'Selva Paranense', 'Yungas'.
var listEcoregions = [
  'Chaco Seco',
];

// Years to process (full collection range). startYear / endYear must match
// the years classified in 02-2 and the bands expected by 04-1.
var startYear = 1985;
var endYear   = 2025;
var yearsList = ee.List.sequence(startYear, endYear).getInfo();

// Smoothing window (±2 years → 5-year window, as in the MapBiomas Brasil ATBD)
var temporalWindow = 2;

// 🔁 REPLACE: Input folder (02-2 output) and output folder of this step
// in your own asset tree (see docs/assets.md).
var assetBaseClass = 'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/TRIAL_CLASSIFICATION/';
var assetOutput    = 'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/HARMONIZED_CLASSIFICATION/';

var PROP_NOMBRE_ECO   = 'LEVEL_2';

// --- Patagonia settings (hybrid) ---
// Ecoregions 100% (or almost 100%) inside Patagonia:
//   1985 and 1987–1996 were not classified.
//   For those years, the whole image is 1986.
var ecorregionesPatagonicas100 = [
  'Bosques Patagónicos',
  'Estepa Patagónica',
  'Islas del Atlántico Sur'
];

// Ecoregions partly inside Patagonia:
//   ALL years were classified (1986–2025).
//   For 1987–1996, mosaic: 1986 inside Patagonia, the year's image outside.
//   For 1985, 1986 is always used (global rule).
var ecorregionesPatagonicasParciales = [
  'Altos Andes',
  'Monte de Llanuras y Mesetas'
];

// Existing years per ecoregion type
var aniosExistentes = {
  // 100% Patagonian: only 1986, then from 1997
  'patagonica100': [1986, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004,
                    2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
                    2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025],

  // Partial and non-Patagonian: every year 1986–2025
  'completas': [1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996,
                1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004,
                2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
                2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]
};


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS AND PATAGONIA OUTLINE)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons, name in
// PROP_NOMBRE_ECO). Use the same asset as in 01-3 / 02-2.
var PATH_ECORREGIONES = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions';
var ecorregiones = ee.FeatureCollection(PATH_ECORREGIONES);

// 🔁 REPLACE (optional): Outline of the area where years 1987-1996 are
// replaced by 1986 (FeatureCollection of polygons; here, Patagonia). Only
// used for the ecoregions in ecorregionesPatagonicasParciales.
var patagoniaShape = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/patagonia_outline'
);


// ============================================================
// SECTION 3 — INPUT DATA: ANNUAL PROBABILITIES (02-2)
// ============================================================

// Loads the image of one year for one ecoregion
function loadProbaImage(ecoSlug, year) {
  var path = assetBaseClass + 'CLASSIF_' + ecoSlug + '_' + year;
  return ee.Image(path).set('year', year);
}


// ============================================================
// SECTION 4 — GAP-YEAR FILLING (Patagonia rules)
// ============================================================
// Loads the whole time series applying the rules of the ecoregion type.
function loadProbabilityImages(ecoSlug, ecoGeom, ecoName) {

  // Ecoregion type
  var esPatagonica100     = ecorregionesPatagonicas100.indexOf(ecoName) !== -1;
  var esPatagonicaParcial = ecorregionesPatagonicasParciales.indexOf(ecoName) !== -1;

  // Years that exist as assets for this ecoregion
  var listaExistentes = esPatagonica100
    ? aniosExistentes.patagonica100
    : aniosExistentes.completas;

  // 1986 image (always exists)
  var img1986 = loadProbaImage(ecoSlug, 1986);

  // Spatial mask: 1 inside the Patagonia outline, 0 outside
  // (only used for partly Patagonian ecoregions)
  var maskPatagonia = ee.Image.constant(0).byte()
    .paint(patagoniaShape, 1)
    .rename('mask_patagonia');

  // Problem years in Patagonia
  var aniosPatagonicos = [1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996];

  var images = yearsList.map(function(year) {

    // CASE A: year 1985 → ALWAYS replaced by 1986 (global rule)
    if (year === 1985) {
      return img1986.set('year', year);
    }

    // CASE B: 100% Patagonian ecoregion + missing year → whole image is 1986
    if (esPatagonica100 && listaExistentes.indexOf(year) === -1) {
      return img1986.set('year', year);
    }

    // CASE C: partly Patagonian ecoregion + year 1987–1996 → spatial MOSAIC
    if (esPatagonicaParcial && aniosPatagonicos.indexOf(year) !== -1) {
      var imgAnio = loadProbaImage(ecoSlug, year);
      // Inside Patagonia (mask=1): replace with 1986.
      // Outside (mask=0): keep the year's image.
      var mosaico = imgAnio.where(maskPatagonia.eq(1), img1986);
      return mosaico.set('year', year);
    }

    // CASE D: any other case → load the year's own image
    return loadProbaImage(ecoSlug, year);
  });

  return ee.ImageCollection.fromImages(images);
}


// ============================================================
// SECTION 5 — TEMPORAL SMOOTHING
// ============================================================
// Mean over a ±temporalWindow-year window
function temporalHarmonization(probCol) {
  var join = ee.Join.saveAll({matchesKey: 'images'});
  var filter = ee.Filter.maxDifference({
    difference: temporalWindow,
    leftField:  'year',
    rightField: 'year'
  });
  var joinedCol = join.apply(probCol, probCol, filter);
  var harmonized = ee.ImageCollection(joinedCol.map(function(image) {
    var imagesList = ee.ImageCollection.fromImages(ee.List(image.get('images')));
    var meanProb   = imagesList.reduce(ee.Reducer.mean());
    return meanProb.set('year', image.get('year'));
  }));
  return harmonized;
}


// ============================================================
// SECTION 6 — PROCESSING PER ECOREGION AND EXPORT
// ============================================================
// One export task per ecoregion, inside the loop.
listEcoregions.forEach(function(ecoName) {

  var ecoSlug = ecoName.replace(/[^a-zA-Z0-9]/g, '_');
  var ecoGeom = ecorregiones.filter(ee.Filter.eq(PROP_NOMBRE_ECO, ecoName)).geometry();

  // Load the original probabilities (with Patagonia rules applied)
  var probCol = loadProbabilityImages(ecoSlug, ecoGeom, ecoName);

  // Apply temporal harmonization (±2-year smoothing)
  var harmonizedCol = temporalHarmonization(probCol);

  // Convert to a multiband image (one band per year)
  var bandNames = yearsList.map(function(year) {
    return 'classification_' + year;
  });

  var imgMultibanda = ee.ImageCollection(yearsList.map(function(year) {
    var img = harmonizedCol.filter(ee.Filter.eq('year', year)).first();
    return ee.Image(img).rename('classification_' + year);
  })).toBands().rename(bandNames);

  Export.image.toAsset({
    image:       imgMultibanda.toByte(),
    description: 'HARMONIZED_PROBA_' + ecoSlug,
    // 🔁 REPLACE (via Section 1): assetId uses assetOutput, your own folder.
    assetId:     assetOutput + 'HARMONIZED_PROBA_' + ecoSlug,
    // 🔁 REPLACE (via Section 2): region = bounding box of the ecoregion.
    region:      ecoGeom.bounds(100),
    scale:       30,
    maxPixels:   1e13
  });
});
