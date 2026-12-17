// ============================================================
// MapBiomas Argentina · Urban | Script 02-2 — Annual urban probability per ecoregion
// ============================================================
//
// DESCRIPTION:
//   For each selected ecoregion and each year of the chosen period, builds
//   the Landsat mosaic and classifies it with a Random Forest (100 trees,
//   probability mode) trained with the samples of the period (1985, 2005 or
//   2020) plus the complementary polygons, if any. The output is the urban
//   probability (0-100) clipped to the search area.
//
// METHODOLOGY:
//   1. Detect the optional imports ComplUrbano / ComplNoUrbano and convert
//      them to repeated points (one per pixel, FACTOR_MULTIPLICADOR times).
//   2. Draw the urban samples of the period (01-4) and the non-urban samples
//      (01-3) of the ecoregion, and add the complementary points.
//   3. For every year in LISTA_ANOS: build the mosaic, classify, export.
//
// INPUT:
//   - SAMPLES/nonurban_samples_v1 (01-3) and urban_samples_{period} (01-4).
//   - Ecoregions (name in LEVEL_2) and search area.
//   - Optional hand-drawn imports ComplUrbano / ComplNoUrbano (copy them
//     from 02-1). Paste them before running the script for that ecoregion.
//
// OUTPUT:
//   - CLASSIFICATION/TRIAL_CLASSIFICATION/CLASSIF_{ecoregion_slug}_{year}
//     (urban probability 0-100, one asset per year).
//
// HOW TO RUN: once per ecoregion and period (PERIODO_ELEGIDO + LISTA_ANOS).
//
// PREVIOUS STEP: 02-1-complementary_samples_test.js (optional) / 01-4
// NEXT STEP:     03-1-temporal_harmonization.js
//
// AUTHORS: Luna Schteingart.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
var PERIODO_ELEGIDO = 1985; // Options: 1985, 2005 or 2020

// Years to classify: all the years of the chosen period.
//   1985 -> 1985 to 2004
//           (fully Patagonian ecoregions: 1985, 1986, 1997 to 2004, because
//           of poor Landsat coverage; 03-1 fills the missing years)
//   2005 -> 2005 to 2019
//   2020 -> 2020 to 2025
// The output names (CLASSIF_{eco}_{year}) are read by 03-1; keep the years
// consistent across the pipeline.
var LISTA_ANOS      = [1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004]; // Years to classify

// Ecoregion(s) to classify. Names must match the ecoregion asset (LEVEL_2).
// MapBiomas Argentina names: 'Altos Andes', 'Bosques Patagónicos',
// 'Campos y Malezales', 'Chaco Húmedo', 'Chaco Seco', 'Delta e Islas del
// Paraná', 'Espinal', 'Estepa Patagónica', 'Esteros del Iberá', 'Islas del
// Atlántico Sur', 'Monte de Llanuras y Mesetas', 'Monte de Sierras y
// Bolsones', 'Pampa1', 'Pampa2', 'Pampa3', 'Puna', 'Selva Paranense', 'Yungas'.
var listEcoregions = [
  'Puna',
];

// Constants for probability mode and the weight factor of the
// complementary samples
var VALOR_CLASE_URBANO    = 1;    // 100% urban
var VALOR_CLASE_NO_URBANO = 0;    // 0% urban
var FACTOR_MULTIPLICADOR  = 10;

var PROP_NOMBRE_ECO   = 'LEVEL_2';

// How many urban samples train the model of each ecoregion and period:
//   'Original'   = the quota in targetUrbano
//   'Balanceado' = as many urban as non-urban samples
// These are the choices behind the MapBiomas Argentina map.
var TIPO_MUESTRA = {
  'Altos Andes':                  {1985: 'Balanceado', 2005: 'Balanceado', 2020: 'Balanceado'},
  'Bosques Patagónicos':          {1985: 'Original',   2005: 'Original',   2020: 'Original'},
  'Campos y Malezales':           {1985: 'Original',   2005: 'Balanceado', 2020: 'Balanceado'},
  'Chaco Húmedo':                 {1985: 'Original',   2005: 'Original',   2020: 'Original'},
  'Chaco Seco':                   {1985: 'Original',   2005: 'Original',   2020: 'Original'},
  'Delta e Islas del Paraná':     {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Espinal':                      {1985: 'Balanceado', 2005: 'Balanceado', 2020: 'Balanceado'},
  'Estepa Patagónica':            {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Esteros del Iberá':            {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Islas del Atlántico Sur':      {1985: 'Original',   2005: 'Original',   2020: 'Original'},
  'Monte de Llanuras y Mesetas':  {1985: 'Balanceado', 2005: 'Balanceado', 2020: 'Balanceado'},
  'Monte de Sierras y Bolsones':  {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Pampa1':                       {1985: 'Original',   2005: 'Original',   2020: 'Original'},
  'Pampa2':                       {1985: 'Balanceado', 2005: 'Balanceado', 2020: 'Balanceado'},
  'Pampa3':                       {1985: 'Balanceado', 2005: 'Balanceado', 2020: 'Balanceado'},
  'Puna':                         {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Selva Paranense':              {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'},
  'Yungas':                       {1985: 'Original',   2005: 'Original',   2020: 'Balanceado'}
};

// Urban quota per ecoregion (same table as 01-4, with Pampa split in three)
var targetUrbano = ee.Dictionary({
  'Altos Andes':                    12,
  'Bosques Patagónicos':            56,
  'Campos y Malezales':             79,
  'Chaco Húmedo':                  199,
  'Chaco Seco':                    854,
  'Delta e Islas del Paraná':      250,
  'Espinal':                       724,
  'Estepa Patagónica':             159,
  'Esteros del Iberá':              47,
  'Monte de Llanuras y Mesetas':   611,
  'Monte de Sierras y Bolsones':   112,
  'Pampa1':                        409,
  'Pampa2':                       1636,
  'Pampa3':                        644,
  'Puna':                           14,
  'Selva Paranense':               145,
  'Yungas':                        207,
  'Islas del Atlántico Sur':         2
});

// Non-urban quota of the three Pampa parts. In the other ecoregions 01-3
// already exports the final quota.
var targetNoUrbanoPampa = ee.Dictionary({
  'Pampa1':  809,
  'Pampa2': 1555,
  'Pampa3': 1328
});

// Mosaic bands used as predictors (produced by auxiliary/mosaic_production.js)
var Bands = [
  'BLUE', 'GREEN', 'RED', 'NIR', 'SWIR1', 'SWIR2', 'NDVI', 'EVI', 'EVI2', 'SAVI',
  'MNDWI', 'NDWIm', 'AWEIsh', 'NDBI', 'NBR', 'NDRI', 'BAI', 'UI', 'NDUI', 'BSI', 'BU',
  'GV', 'NPV', 'SOIL', 'CLOUD', 'GVS', 'SHADE', 'NDFI', 'SUBS', 'VEG', 'DARK',
  'EVI_p10', 'EVI_p90', 'EVI2_p10', 'EVI2_p90', 'EVI_dif9010', 'EVI2_dif9010',
  'EBBI', 'EBBI_p25', 'EBBI_p75', 'EBBI_dif7525', 'EBBI_p90'
];


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons, name in
// PROP_NOMBRE_ECO), with Pampa split into Pampa1, Pampa2 and Pampa3.
var PATH_ECORREGIONES = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions';


// ============================================================
// SECTION 3 — INPUT DATA (COMPLEMENTARY SAMPLES, MODULES, SAMPLES)
// ============================================================
// --- Complementary polygons (hand-drawn), detected automatically ---
// If you drew polygons as imports named 'ComplUrbano' and/or
// 'ComplNoUrbano', the script uses them. If not, it runs with empty
// complementary samples; nothing needs to change.

// Returns the import if it exists, or an empty FeatureCollection
function obtenerComplOpcional(nombreImport) {
  try {
    var fc = eval(nombreImport);
    // If the variable exists but is not a valid FeatureCollection, return empty
    if (fc && fc instanceof ee.FeatureCollection) {
      return fc;
    }
    return ee.FeatureCollection([]);
  } catch (e) {
    return ee.FeatureCollection([]);
  }
}

var fcComplUrbano   = obtenerComplOpcional('ComplUrbano');
var fcComplNoUrbano = obtenerComplOpcional('ComplNoUrbano');

function poligonosAPuntos(poligonos, valorClase) {
  var imgBase = ee.Image.constant(valorClase).rename('value').toInt();

  var puntosUnicos = imgBase.sampleRegions({
    collection: poligonos,
    scale: 30,
    geometries: true,
    tileScale: 2
  }).map(function(f) {
    return ee.Feature(f.geometry(), {'value': f.get('value')});
  });

  var listaRepetida = ee.List.repeat(puntosUnicos, FACTOR_MULTIPLICADOR);
  return ee.FeatureCollection(listaRepetida).flatten();
}

// Server-side: if the FC is empty, sampleRegions returns empty and the merge adds nothing
var puntosComplementarios = ee.FeatureCollection(
  ee.Algorithms.If(
    fcComplUrbano.size().gt(0),
    poligonosAPuntos(fcComplUrbano, VALOR_CLASE_URBANO),
    ee.FeatureCollection([])
  )
).merge(
  ee.FeatureCollection(
    ee.Algorithms.If(
      fcComplNoUrbano.size().gt(0),
      poligonosAPuntos(fcComplNoUrbano, VALOR_CLASE_NO_URBANO),
      ee.FeatureCollection([])
    )
  )
);

// --- Modules of this repository (auxiliary/) ---
//   class_lib.js
//     batchClass.getFeatureSpace(mosaic, samples)
//       Samples every mosaic band at the training points.
//     batchClass.classifying(bands, samples, nTrees, mosaic)
//       Trains smileRandomForest in PROBABILITY mode and returns the urban
//       probability 0-100.
//   mosaic_production.js
//     batchMosaic.mosaicGen(year, geometry)
//       Landsat annual mosaic with the bands listed in `Bands`.
//
// 🔁 REPLACE: Update the paths below to the GEE script URL where you saved
// the auxiliary/ folder. Format: 'users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/<module>.js'
var batchClass  = require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/class_lib.js');
var batchMosaic = require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/mosaic_production.js');

// --- Samples and search area ---
// 🔁 REPLACE: Folder holding the samples exported by 01-3 and 01-4.
var BASE_PATH_SAMPLES = 'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/';

var ecorregiones = ee.FeatureCollection(PATH_ECORREGIONES);
// 🔁 REPLACE: Search area (FeatureCollection of polygons) where urban areas
// are classified (e.g. a buffer around settlements). See docs/assets.md.
var envolventes  = ee.FeatureCollection('projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/search_area');

var samplesNoUrbano = ee.FeatureCollection(BASE_PATH_SAMPLES + 'nonurban_samples_v1')
  .map(function(f) { return f.set('value', f.get('class')); });

var samplesUrbanoGlobal = ee.FeatureCollection(BASE_PATH_SAMPLES + 'urban_samples_' + PERIODO_ELEGIDO)
  .map(function(f) { return f.set('value', f.get('class')); });


// ============================================================
// SECTION 4 — TRAINING SAMPLES PER ECOREGION
// ============================================================
// Returns the urban and non-urban samples of one ecoregion. Urban samples are
// half from highly urbanized points (grid_code 7-10) and half from less urban
// ones (2-6); if the first group is short, the second completes the quota.
// Samples carry the name of the 16-ecoregion layer, so Pampa1, Pampa2 and
// Pampa3 take the 'Pampa' samples that fall inside their own polygon.
function seleccionarMuestras(ecoName, ecoGeom) {
  var esPampa = ecoName.indexOf('Pampa') !== -1;
  var ecoSearchName = esPampa ? 'Pampa' : ecoName;

  var noUrb = samplesNoUrbano.filter(ee.Filter.eq('ecorregion', ecoSearchName));
  var ecoUrb = samplesUrbanoGlobal.filter(ee.Filter.eq('ecorregion', ecoSearchName));
  if (esPampa) {
    noUrb = noUrb.filterBounds(ecoGeom)
      .sort('_rand')
      .limit(ee.Number(targetNoUrbanoPampa.get(ecoName)).int());
    ecoUrb = ecoUrb.filterBounds(ecoGeom);
  }

  var sizeUrbMax = ecoUrb.size();
  var nTarget = TIPO_MUESTRA[ecoName][PERIODO_ELEGIDO] === 'Balanceado'
    ? noUrb.size().min(sizeUrbMax)
    : ee.Number(targetUrbano.get(ecoName)).min(sizeUrbMax);

  var nTotal = ee.Number(nTarget).int();
  var nMitad = nTotal.divide(2).ceil().int();

  var grupoA = ecoUrb.filter(ee.Filter.rangeContains('grid_code', 2, 6)).sort('_rand');
  var grupoB = ecoUrb.filter(ee.Filter.rangeContains('grid_code', 7, 10)).sort('_rand');

  var tomadosB = grupoB.limit(nMitad);
  var nA = nMitad.add(nMitad.subtract(tomadosB.size()).max(0));
  var urbBase = grupoA.limit(nA).merge(tomadosB);

  return {urbanas: urbBase, noUrbanas: noUrb};
}


// ============================================================
// SECTION 5 — CLASSIFICATION PER ECOREGION AND YEAR + EXPORT
// ============================================================
// The export runs inside the per-year loop (one asset per year), so the
// classification and export share this section.
function processEcoregion(ecoName) {

  var ecoGeom = ecorregiones.filter(ee.Filter.eq(PROP_NOMBRE_ECO, ecoName)).geometry();
  var envolvEco    = envolventes.filterBounds(ecoGeom);
  var boundsSimple = envolvEco.geometry().bounds(100);
  var boundsClip   = envolvEco.geometry().dissolve(100).simplify({maxError: 60});
  var ecoSlug      = ecoName.replace(/[^a-zA-Z0-9]/g, '_');

  // --- Get samples ---
  var muestras = seleccionarMuestras(ecoName, ecoGeom);

  // --- Final training collection (base + complementary, if any) ---
  var muestrasBase = muestras.urbanas.merge(muestras.noUrbanas);
  // If puntosComplementarios is empty, the merge does not change muestrasBase
  var muestrasFinales = muestrasBase.merge(puntosComplementarios);

  LISTA_ANOS.forEach(function(year) {
    var mosaic = batchMosaic.mosaicGen(year, boundsSimple);

    // Build the classified image
    var img = batchClass.classifying(
      Bands, batchClass.getFeatureSpace(mosaic, muestrasFinales), 100, mosaic.clip(boundsClip))
      .set('opcion', TIPO_MUESTRA[ecoName][PERIODO_ELEGIDO])
      .set('year', year)
      .set('ecorregion', ecoName);

    Export.image.toAsset({
      image:       img,
      description: 'classif_' + ecoSlug + '_' + year,
      // 🔁 REPLACE: Update assetId to your own GEE asset folder (read by 03-1).
      assetId:     'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/TRIAL_CLASSIFICATION/CLASSIF_' + ecoSlug + '_' + year,
      // 🔁 REPLACE (via Section 3): region = bounding box of the search area
      // inside the ecoregion.
      region:      boundsSimple,
      scale:       30,
      maxPixels:   1e13
    });

  });
}

// Run for the selected ecoregions
listEcoregions.forEach(function(ecoName) {
  processEcoregion(ecoName);
});
