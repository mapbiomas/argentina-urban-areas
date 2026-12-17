/**** Start of imports. If edited, may not auto-convert in the playground. ****/
var ComplUrbano = /* color: #d63000 */ee.FeatureCollection([]),
    ComplNoUrbano = /* color: #98ff00 */ee.FeatureCollection([]);
/***** End of imports. If edited, may not auto-convert in the playground. *****/

// ============================================================
// MapBiomas Argentina · Urban | Script 02-1 — Interactive test with complementary samples (no export)
// ============================================================
//
// DESCRIPTION:
//   Classifies ONE year for the selected ecoregion with a Random Forest in
//   probability mode and shows two layers: base samples only, and base
//   samples + complementary polygons drawn by hand (ComplUrbano /
//   ComplNoUrbano). Use it to draw and check complementary samples before
//   running 02-2, where the same polygons are pasted.
//
// METHODOLOGY:
//   1. Convert the complementary polygons to one point per 30 m pixel and
//      repeat them FACTOR_MULTIPLICADOR times to give them weight.
//   2. Draw the urban (01-4, period PERIODO_ELEGIDO) and non-urban (01-3)
//      samples of the ecoregion, with the quotas of Section 1.
//   3. Build the Landsat mosaic of ANIO_A_VISUALIZAR over the search area.
//   4. Classify twice (with and without complementary samples) and display.
//
// INPUT:
//   - SAMPLES/nonurban_samples_v1 (01-3) and urban_samples_{period} (01-4).
//   - Ecoregions (name in LEVEL_2) and search area (polygons where the
//     classification runs).
//   - Hand-drawn imports ComplUrbano / ComplNoUrbano (empty in this repository).
//
// OUTPUT:
//   - None (map layers only).
//
// NOTE ON VISUALIZATION: this is an interactive tool, so it keeps its
//   Map.addLayer() calls on purpose.
//
// PREVIOUS STEP: 01-4-urban_samples.js
// NEXT STEP:     02-2-export_probabilities.js
//
// AUTHORS: Luna Schteingart.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// PERIODO_ELEGIDO selects the urban samples of 01-4 (1985, 2005 or 2020).
var PERIODO_ELEGIDO = 2020;
var ANIO_A_VISUALIZAR = 2024; // Only one year is shown, for a quick check

// Complementary polygons: draw them as imports named 'ComplUrbano' and
// 'ComplNoUrbano'. Polygons should cover 5 to 20 pixels, since one sample
// is taken per pixel in the polygon.

// Class values for probability mode (0 and 1)
var VALOR_CLASE_URBANO = 1;    // 100% urban
var VALOR_CLASE_NO_URBANO = 0; // 0% urban

// Weight factor for complementary samples (number of repetitions)
var FACTOR_MULTIPLICADOR = 10;

// Ecoregion(s) to test. Names must match the ecoregion asset (LEVEL_2).
// MapBiomas Argentina names: 'Altos Andes', 'Bosques Patagónicos',
// 'Campos y Malezales', 'Chaco Húmedo', 'Chaco Seco', 'Delta e Islas del
// Paraná', 'Espinal', 'Estepa Patagónica', 'Esteros del Iberá', 'Islas del
// Atlántico Sur', 'Monte de Llanuras y Mesetas', 'Monte de Sierras y
// Bolsones', 'Pampa1', 'Pampa2', 'Pampa3', 'Puna', 'Selva Paranense', 'Yungas'.
var listEcoregions = [
  'Estepa Patagónica',
];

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

// Visualization of the urban probability (0-100)
var imageVisParam = { min: 0, max: 100, palette: ["68ff0a", "fbff08", "ff3406"], opacity: 0.95 };

// Mosaic bands used as predictors (produced by auxiliary/mosaic_production.js)
var Bands = [
  'BLUE', 'GREEN', 'RED', 'NIR', 'SWIR1', 'SWIR2', 'NDVI', 'EVI', 'EVI2', 'SAVI',
  'MNDWI', 'NDWIm', 'AWEIsh', 'NDBI', 'NBR', 'NDRI', 'BAI', 'UI', 'NDUI', 'BSI', 'BU',
  'GV', 'NPV', 'SOIL', 'CLOUD', 'GVS', 'SHADE', 'NDFI', 'SUBS', 'VEG', 'DARK',
  'EVI_p10', 'EVI_p90', 'EVI2_p10', 'EVI2_p90', 'EVI_dif9010', 'EVI2_dif9010',
  'EBBI', 'EBBI_p25', 'EBBI_p75', 'EBBI_dif7525', 'EBBI_p90'
];


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS AND SEARCH AREA)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons, name in
// PROP_NOMBRE_ECO), with Pampa split into Pampa1, Pampa2 and Pampa3.
var PATH_ECORREGIONES = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions';


// ============================================================
// SECTION 3 — INPUT DATA (MODULES AND SAMPLES)
// ============================================================
// 🔁 REPLACE: Folder holding the samples exported by 01-3 and 01-4.
var BASE_PATH_SAMPLES = 'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/';

// Complementary polygons -> repeated points (one per pixel)
function poligonosAPuntos(poligonos, valorClase) {
  var imgBase = ee.Image.constant(valorClase).rename('value').toInt();

  // Extract 1 point per pixel
  var puntosUnicos = imgBase.sampleRegions({
    collection: poligonos,
    scale: 30, // Pixel centroids
    geometries: true,
    tileScale: 2
  }).map(function(f) {
    return ee.Feature(f.geometry(), {'value': f.get('value')});
  });

  // Repeat the collection so the model pays attention to them
  var listaRepetida = ee.List.repeat(puntosUnicos, FACTOR_MULTIPLICADOR);
  return ee.FeatureCollection(listaRepetida).flatten();
}

var puntosComplementarios = poligonosAPuntos(ComplUrbano, VALOR_CLASE_URBANO)
  .merge(poligonosAPuntos(ComplNoUrbano, VALOR_CLASE_NO_URBANO));

// Modules of this repository (auxiliary/):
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
// SECTION 5 — CLASSIFICATION AND DISPLAY PER ECOREGION
// ============================================================
function processEcoregion(ecoName) {

  var ecoGeom = ecorregiones.filter(ee.Filter.eq(PROP_NOMBRE_ECO, ecoName)).geometry();
  var boundsSimple = envolventes.filterBounds(ecoGeom).geometry().bounds(100);
  var boundsClip   = envolventes.filterBounds(ecoGeom).geometry().dissolve(100).simplify({maxError: 60});

  // --- Get samples ---
  var muestras = seleccionarMuestras(ecoName, ecoGeom);

  // --- Build the two training collections ---
  var muestrasBase = muestras.urbanas.merge(muestras.noUrbanas);
  var muestrasConComplementos = muestrasBase.merge(puntosComplementarios);

  // --- Classification ---
  var mosaic = batchMosaic.mosaicGen(ANIO_A_VISUALIZAR, boundsSimple);

  // 1. Image with base samples only
  var imgBase = batchClass.classifying(
    Bands, batchClass.getFeatureSpace(mosaic, muestrasBase), 100, mosaic.clip(boundsClip)
  );

  // 2. Image with base samples + complementary polygons
  var imgComp = batchClass.classifying(
    Bands, batchClass.getFeatureSpace(mosaic, muestrasConComplementos), 100, mosaic.clip(boundsClip)
  );

  // --- Display (purpose of this script) ---
  Map.addLayer(mosaic.select(['RED', 'GREEN', 'BLUE']), {min: 1012.96, max: 1203.04, gamma: 1.4}, 'RGB mosaic', false);
  Map.addLayer(imgBase.toByte(), imageVisParam, '1. Base', false);
  Map.addLayer(imgComp.toByte(), imageVisParam, '2. Base + Complementos', true);
}


// ============================================================
// SECTION 6 — RUN (no export: this script only displays layers)
// ============================================================
listEcoregions.forEach(function(ecoName) {
  processEcoregion(ecoName);
});
