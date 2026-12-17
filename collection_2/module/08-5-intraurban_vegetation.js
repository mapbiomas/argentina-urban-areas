// ============================================================
// MapBiomas Argentina · Urban | Script 08-5 — Intra-urban vegetation (per ecoregion)
// ============================================================
//
// DESCRIPTION:
//   Classifies, for one ecoregion and every year 1985-2025, the urban area
//   and its surroundings into nine intra-urban vegetation classes, using the
//   urban map, the harmonized urban probability (03-1), the holes of 08-4
//   and an annual land cover map.
//
// METHODOLOGY:
//   1. Urban patch (class 24 of the final map):
//        241 intra-urban vegetation where the harmonized probability is
//            below a vegetation threshold (per ecoregion and period);
//        240 urban non-vegetated otherwise.
//      The threshold is a percentile of the urban threshold table of 04-1
//      (p10 or p7_5, set in CRITERIO_VEGETACION) or a fixed value.
//   2. Holes (08-4) that are not urban, by land cover:
//        242 large green space (natural cover)   243 water   244 other.
//   3. Edge (inside the domain, outside urban and holes), by land cover:
//        245 natural   246 water   247 non-vegetated   248 anthropic.
//   4. Spatial filter: class 242 patches smaller than 22 pixels
//      (8-connected) become 241.
//   5. Temporal filter W3 on class 241: value → X → value becomes value.
//      The first and last years are not changed.
//   0 = no class inside the domain.
//
// INPUT:
//   - Final urban map (06-6) and HARMONIZED_PROBA_{eco} (03-1).
//   - HOLES_GEE_{eco}_1985_2025 (08-4).
//   - Annual land cover map with the MapBiomas legend (classification_YYYY,
//     1985-2025).
//   - Ecoregions (name in LEVEL_2) and search area.
//
// OUTPUT:
//   - MODULE/URBANVEG/VEGINTRAURB_{eco}_v4: bands classification_1985 ...
//     classification_2025, values 0 and 240-248, uint16.
//
// HOW TO RUN: once per ecoregion (ECO_NAME), after 08-4 for that ecoregion.
//
// PREVIOUS STEP: 08-4-intraurban_holes.js
// NEXT STEP:     08-6-intraurban_vegetation_integration.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// 🔁 REPLACE: Root of your urban asset tree (see docs/assets.md).
var BASE_PATH = 'projects/YOUR-PROJECT/assets/URBAN/';

// Folders: holes (08-4) and output of this step
var HOLES_FOLDER = BASE_PATH + 'MODULE/URBANVEG/HOLES/';
var EXPORT_FOLDER = BASE_PATH + 'MODULE/URBANVEG/';

// Ecoregion to process. Name must match the ecoregion asset (LEVEL_2).
// MapBiomas Argentina names: 'Altos Andes', 'Bosques Patagónicos',
// 'Campos y Malezales', 'Chaco Húmedo', 'Chaco Seco', 'Delta e Islas del
// Paraná', 'Espinal', 'Estepa Patagónica', 'Esteros del Iberá', 'Islas del
// Atlántico Sur', 'Monte de Llanuras y Mesetas', 'Monte de Sierras y
// Bolsones', 'Pampa1', 'Pampa2', 'Pampa3', 'Puna', 'Selva Paranense', 'Yungas'.
var ECO_NAME = 'Yungas';
var ECO_FIELD = 'LEVEL_2';

var YEARS = ['1985','1986','1987','1988','1989',
  '1990','1991','1992','1993','1994','1995',
  '1996','1997','1998','1999','2000',
  '2001','2002','2003','2004','2005',
  '2006','2007','2008','2009','2010',
  '2011','2012','2013','2014','2015',
  '2016','2017','2018','2019','2020',
  '2021','2022','2023', '2024', '2025'];

var URBAN_VALUE = 24;
var escala = 30;

// Ecoregion name → asset-safe slug (same function as 08-4)
function ecoToSlug(name) {
  var slug = '';
  for (var i = 0; i < name.length; i++) {
    var c = name.charAt(i);
    var code = name.charCodeAt(i);
    if (c === ' ') slug += '_';
    else if (code < 128) slug += c;
    else slug += '_';
  }
  return slug.replace(/_+/g, '_');
}

// --- Probability thresholds per ecoregion and period ---
// Same table as 04-1 (MapBiomas Argentina values).
var UMBRALES_POR_PERIODO = {
  'Espinal': { '1985-2004': {roc: 39.75, p15: 46.50, p10: 39.61, p7_5: 35.96}, '2005-2019': {roc: 35.73, p15: 55.60, p10: 43.35, p7_5: 35.66}, '2020-2025': {roc: 42.33, p15: 67.17, p10: 56.35, p7_5: 49.11} },
  'Pampa1': { '1985-2004': {roc: 25.75, p15: 28.57, p10: 22.88, p7_5: 19.69}, '2005-2019': {roc: 26.13, p15: 40.96, p10: 30.16, p7_5: 24.52}, '2020-2025': {roc: 39.33, p15: 56.37, p10: 44.97, p7_5: 37.10} },
  'Pampa2': { '1985-2004': {roc: 40.40, p15: 50.59, p10: 38.33, p7_5: 31.95}, '2005-2019': {roc: 32.13, p15: 63.73, p10: 50.69, p7_5: 41.70}, '2020-2025': {roc: 38.67, p15: 73.17, p10: 61.50, p7_5: 53.67} },
  'Pampa3': { '1985-2004': {roc: 41.85, p15: 46.55, p10: 40.23, p7_5: 36.29}, '2005-2019': {roc: 50.60, p15: 62.94, p10: 55.08, p7_5: 49.48}, '2020-2025': {roc: 48.33, p15: 60.98, p10: 53.60, p7_5: 48.41} },
  'Puna': { '1985-2004': {roc: 15.15, p15: 8.42,  p10: 6.43,  p7_5: 4.69}, '2005-2019': {roc: 23.73, p15: 18.23, p10: 13.87, p7_5: 11.38}, '2020-2025': {roc: 36.17, p15: 35.28, p10: 28.55, p7_5: 23.08} },
  'Campos y Malezales': { '1985-2004': {roc: 30.35, p15: 39.32, p10: 32.75, p7_5: 29.95}, '2005-2019': {roc: 45.67, p15: 67.06, p10: 57.93, p7_5: 51.85}, '2020-2025': {roc: 37.00, p15: 65.88, p10: 53.55, p7_5: 49.18} },
  'Altos Andes': { '1985-2004': {roc: 47.60, p15: 42.64, p10: 39.17, p7_5: 37.61}, '2005-2019': {roc: 48.93, p15: 53.52, p10: 49.87, p7_5: 47.43}, '2020-2025': {roc: 50.67, p15: 52.38, p10: 51.50, p7_5: 50.85} },
  'Chaco Seco': { '1985-2004': {roc: 27.90, p15: 28.50, p10: 22.41, p7_5: 19.20}, '2005-2019': {roc: 25.00, p15: 29.75, p10: 21.80, p7_5: 17.88}, '2020-2025': {roc: 23.50, p15: 34.33, p10: 26.33, p7_5: 22.01} },
  'Monte de Llanuras y Mesetas': { '1985-2004': {roc: 40.60, p15: 41.85, p10: 36.00, p7_5: 32.60}, '2005-2019': {roc: 44.00, p15: 52.20, p10: 41.82, p7_5: 35.50}, '2020-2025': {roc: 41.67, p15: 52.33, p10: 44.67, p7_5: 39.83} },
  'Monte de Sierras y Bolsones': { '1985-2004': {roc: 28.45, p15: 24.77, p10: 21.05, p7_5: 19.16}, '2005-2019': {roc: 34.80, p15: 24.10, p10: 18.90, p7_5: 16.25}, '2020-2025': {roc: 43.17, p15: 45.71, p10: 40.92, p7_5: 38.04} },
  'Selva Paranense': { '1985-2004': {roc: 28.95, p15: 26.54, p10: 20.82, p7_5: 17.72}, '2005-2019': {roc: 26.47, p15: 25.63, p10: 19.57, p7_5: 15.86}, '2020-2025': {roc: 46.00, p15: 61.33, p10: 49.58, p7_5: 44.92} },
  'Yungas': { '1985-2004': {roc: 24.90, p15: 22.71, p10: 18.36, p7_5: 16.16}, '2005-2019': {roc: 19.73, p15: 26.46, p10: 18.83, p7_5: 15.49}, '2020-2025': {roc: 37.33, p15: 55.00, p10: 41.90, p7_5: 35.45} },
  'Bosques Patagónicos': { '1985-2004': {roc: 21.75, p15: 34.23, p10: 25.94, p7_5: 22.00}, '2005-2019': {roc: 34.93, p15: 43.75, p10: 38.20, p7_5: 33.64}, '2020-2025': {roc: 30.33, p15: 46.91, p10: 40.07, p7_5: 35.02} },
  'Chaco Húmedo': { '1985-2004': {roc: 25.40, p15: 24.61, p10: 19.19, p7_5: 16.32}, '2005-2019': {roc: 23.40, p15: 26.61, p10: 17.43, p7_5: 12.50}, '2020-2025': {roc: 22.67, p15: 29.18, p10: 18.02, p7_5: 12.76} },
  'Delta e Islas del Paraná': { '1985-2004': {roc: 30.95, p15: 49.42, p10: 42.33, p7_5: 38.48}, '2005-2019': {roc: 21.33, p15: 52.98, p10: 39.65, p7_5: 32.68}, '2020-2025': {roc: 44.83, p15: 77.67, p10: 68.83, p7_5: 62.59} },
  'Estepa Patagónica': { '1985-2004': {roc: 37.20, p15: 36.13, p10: 30.53, p7_5: 27.04}, '2005-2019': {roc: 35.87, p15: 42.44, p10: 37.36, p7_5: 34.61}, '2020-2025': {roc: 51.83, p15: 57.85, p10: 51.73, p7_5: 47.00} },
  'Esteros del Iberá': { '1985-2004': {roc: 34.35, p15: 36.08, p10: 30.78, p7_5: 27.63}, '2005-2019': {roc: 36.93, p15: 39.17, p10: 33.75, p7_5: 31.52}, '2020-2025': {roc: 44.17, p15: 54.88, p10: 48.53, p7_5: 46.98} },
  'Islas del Atlántico Sur': { '1985-2004': {roc: 80.85, p15: 81.42, p10: 75.67, p7_5: 74.67}, '2005-2019': {roc: 58.53, p15: 61.97, p10: 57.51, p7_5: 54.85}, '2020-2025': {roc: 44.33, p15: 51.57, p10: 46.47, p7_5: 44.42} }
};

// --- Vegetation criterion per ecoregion and period ---
// Which column of UMBRALES_POR_PERIODO is the vegetation threshold
// (a pixel inside the urban patch with probability below it is class 241),
// or a fixed number.
var CRITERIO_VEGETACION = {
  'Altos Andes':                  {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Bosques Patagónicos':          {'1985-2004': 'p7_5', '2005-2019': 'p7_5', '2020-2025': 'p7_5'},
  'Campos y Malezales':           {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Chaco Húmedo':                 {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Chaco Seco':                   {'1985-2004': 'p7_5', '2005-2019': 'p7_5', '2020-2025': 'p10'},
  'Delta e Islas del Paraná':     {'1985-2004': 'p7_5', '2005-2019': 'p7_5', '2020-2025': 'p7_5'},
  'Espinal':                      {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Estepa Patagónica':            {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Esteros del Iberá':            {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Monte de Llanuras y Mesetas':  {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Monte de Sierras y Bolsones':  {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Pampa1':                       {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Pampa2':                       {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Pampa3':                       {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Puna':                         {'1985-2004': 'p7_5', '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Selva Paranense':              {'1985-2004': 'p7_5', '2005-2019': 'p7_5', '2020-2025': 'p7_5'},
  'Yungas':                       {'1985-2004': 'p10',  '2005-2019': 'p10',  '2020-2025': 'p10'},
  'Islas del Atlántico Sur':      {'1985-2004': 60.67,  '2005-2019': 'p7_5', '2020-2025': 37.47}
};

// --- Land cover classes (MapBiomas legend) used for holes and edge ---
// Adjust if your land cover map uses another legend.
var NATURAL  = [3,4,6,66,77,63,12,11,73];
var WATER    = [33,34];
var NONVEG   = [25];
var ANTROPIC = [18,19,36,15,9,21];


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGION ∩ SEARCH AREA)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons, name in ECO_FIELD).
var PATH_ECOREGIONES = BASE_PATH + 'AUXILIARY_DATA/VECTOR/ecoregions';

// 🔁 REPLACE: Search area (FeatureCollection of polygons), the same one used in 02.
var PATH_SEARCH_AREA = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/search_area';

var searchArea = ee.FeatureCollection(PATH_SEARCH_AREA);
var ecorregiones = ee.FeatureCollection(PATH_ECOREGIONES);

var ecoGeom = ecorregiones.filter(ee.Filter.eq(ECO_FIELD, ECO_NAME)).geometry();
var domainGeom = searchArea.geometry().intersection(ecoGeom, 100);
var AOI = domainGeom.dissolve({maxError: 100}).simplify(100);

var aoiMask = ee.Image(0).byte()
  .paint(ee.FeatureCollection([ee.Feature(AOI)]), 1)
  .selfMask();


// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================
// Harmonized probability (03-1), one asset per ecoregion
var HARMONIZED_PROBA_ASSET = BASE_PATH + 'CLASSIFICATION/HARMONIZED_CLASSIFICATION/HARMONIZED_PROBA_';

// 🔁 REPLACE: Final urban map exported by 06-6 (class 24 = urban).
var URBAN_FINAL = BASE_PATH + 'CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2';

// 🔁 REPLACE: Annual land cover map (bands classification_1985 ...
// classification_2025, MapBiomas legend). MapBiomas Argentina used
// Collection 3; public alternative: the MapBiomas Argentina collection.
var PATH_LULC = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/lulc_collection';

var urban = ee.Image(URBAN_FINAL);
var lulc  = ee.Image(PATH_LULC);
var probEco = ee.Image(HARMONIZED_PROBA_ASSET + ecoToSlug(ECO_NAME));

// Holes of this ecoregion (08-4)
var holesFC = ee.FeatureCollection(
  HOLES_FOLDER + 'HOLES_GEE_' + ecoToSlug(ECO_NAME) + '_1985_2025'
);


// ============================================================
// SECTION 4 — THRESHOLD AND ZONE HELPERS
// ============================================================
function getPeriodo(year) {
  if (year >= 1985 && year <= 2004) return '1985-2004';
  if (year >= 2005 && year <= 2019) return '2005-2019';
  if (year >= 2020 && year <= 2025) return '2020-2025';
  return null;
}

// Vegetation threshold for one ecoregion and year
function getUmbralVegetacion(ecoName, year) {
  var periodo = getPeriodo(year);
  if (!periodo) return null;
  var criterio = CRITERIO_VEGETACION[ecoName] && CRITERIO_VEGETACION[ecoName][periodo];
  if (criterio === undefined || criterio === null) return null;
  if (typeof criterio === 'number') return criterio;
  var umbrales = UMBRALES_POR_PERIODO[ecoName] && UMBRALES_POR_PERIODO[ecoName][periodo];
  if (!umbrales) return null;
  return umbrales[criterio];
}

// Urban patch of one year (1 urban, 0 not urban, inside the domain)
function getUrbanMask(year) {
  return urban.select('classification_' + year).eq(URBAN_VALUE)
              .unmask(0).updateMask(aoiMask);
}

// Holes of one year as a raster (1 = hole)
function getHoles(year) {
  var yearNum = Number(year);
  var hy = holesFC.filter(ee.Filter.eq('year', yearNum));
  return ee.Image(0).byte().paint(hy, 1)
          .updateMask(aoiMask).selfMask();
}

// 1 where the image value is in classList, 0 otherwise
function inClasses(img, classList) {
  return img.remap(classList, ee.List.repeat(1, classList.length), 0);
}


// ============================================================
// SECTION 5 — ANNUAL CLASSIFICATION + SPATIAL FILTER
// ============================================================
function classify(year) {
  var urb   = getUrbanMask(year);
  var holes = getHoles(year).unmask(0);
  var lulcY = lulc.select('classification_' + year);

  // Urban patch: 241 below the vegetation threshold, 240 otherwise
  var thr = getUmbralVegetacion(ECO_NAME, year);
  var vegIntra = probEco.select('classification_' + year).lt(thr);
  var manchaClass = urb.multiply(ee.Image(240).where(vegIntra.eq(1), 241));

  // Holes: 242 natural, 243 water, 244 other
  var holeNat = inClasses(lulcY, NATURAL);
  var holeWat = inClasses(lulcY, WATER);
  var holeClass = ee.Image(244)
    .where(holeWat.eq(1), 243)
    .where(holeNat.eq(1), 242)
    .updateMask(holes.eq(1).and(urb.eq(0)));

  // Edge: 245 natural, 246 water, 247 non-vegetated, 248 anthropic
  var borde = urb.eq(0).and(holes.eq(0)).updateMask(aoiMask);
  var bNat = inClasses(lulcY, NATURAL);
  var bWat = inClasses(lulcY, WATER);
  var bNon = inClasses(lulcY, NONVEG);
  var bAnt = inClasses(lulcY, ANTROPIC);
  var bordeClass = ee.Image(0)
    .where(bAnt.eq(1), 248)
    .where(bNon.eq(1), 247)
    .where(bWat.eq(1), 246)
    .where(bNat.eq(1), 245)
    .updateMask(borde).selfMask();

  // Assembly (urban patch > holes > edge)
  var out = ee.Image(0)
    .where(bordeClass.unmask(0).gt(0), bordeClass)
    .where(holeClass.unmask(0).gt(0),  holeClass)
    .where(manchaClass.unmask(0).gt(0), manchaClass)
    .updateMask(aoiMask);

  // Spatial filter: class 242 patches < 22 px (8-connected) become 241
  var is242 = out.eq(242);
  var patchSize = is242.connectedPixelCount(22, true);
  var small242 = is242.and(patchSize.lt(22));
  out = out.where(small242, 241);

  return out.rename('classification_' + year).toUint16();
}


// ============================================================
// SECTION 6 — MULTIBAND STACK AND TEMPORAL FILTER (W3)
// ============================================================
var stack = ee.Image(classify(YEARS[0]));
for (var i = 1; i < YEARS.length; i++) {
  stack = stack.addBands(classify(YEARS[i]));
}

// Years with a previous and a next year
var anios_W3 = YEARS.slice(1, YEARS.length - 1);

// W3: value → X → value  ⟹  X becomes value
var mask3 = function(valor, anoStr, imagen) {
  var anoNum = parseInt(anoStr);
  var prev = imagen.select('classification_' + (anoNum - 1));
  var curr = imagen.select('classification_' + anoNum);
  var next = imagen.select('classification_' + (anoNum + 1));

  var mask = prev.eq(valor).and(curr.neq(valor)).and(next.eq(valor));

  return curr.where(mask, valor).rename('classification_' + anoStr);
};

var ventana3 = function(imagen, valor) {
  var img_out = imagen.select('classification_' + YEARS[0]); // first year unchanged
  for (var i = 0; i < anios_W3.length; i++) {
    img_out = img_out.addBands(mask3(valor, anios_W3[i], imagen));
  }
  img_out = img_out.addBands(imagen.select('classification_' + YEARS[YEARS.length - 1])); // last year unchanged
  return img_out;
};

// MapBiomas Argentina applied W3 to class 241 (intra-urban vegetation) only.
// The same call can be repeated for other classes (e.g. 242, 240) if needed.
stack = ventana3(stack, 241);

// Metadata
stack = stack
  .set('ecorregion', ECO_NAME)
  .set('year_start', YEARS[0])
  .set('year_end', YEARS[YEARS.length - 1])
  .set('n_years', YEARS.length)
  .set('legend', '240=urb_noveg;241=veg_intra;242=verde_hole;243=agua_hole;' +
                 '244=otros_hole;245=veg_nat_borde;246=agua_borde;' +
                 '247=noveg_borde;248=antropico_borde');


// ============================================================
// SECTION 7 — EXPORT
// ============================================================
var assetName = 'VEGINTRAURB_' + ecoToSlug(ECO_NAME) + '_v4';
var assetId = EXPORT_FOLDER + assetName;

Export.image.toAsset({
  image: stack,
  description: assetName,
  // 🔁 REPLACE (via Section 1): assetId uses EXPORT_FOLDER, your own folder.
  assetId: assetId,
  // 🔁 REPLACE (via Section 2): region = search area ∩ ecoregion (AOI).
  region: AOI,
  scale: escala,
  maxPixels: 1e13,
  pyramidingPolicy: {'.default': 'mode'}
});
