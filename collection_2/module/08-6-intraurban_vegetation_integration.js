// ============================================================
// MapBiomas Argentina · Urban | Script 08-6 — National integration of intra-urban vegetation
// ============================================================
//
// DESCRIPTION:
//   Merges the VEGINTRAURB_{eco}_v4 images of every ecoregion (08-5) into
//   one national multiband image, with the same priority rules between
//   ecoregions as the urban integration (05-1), so a city is not cut
//   between two classifications.
//
// METHODOLOGY:
//   1. Value 0 (no class inside the domain) is masked in each ecoregion so
//      it never wins over a neighbouring ecoregion with a class.
//   2. Pampa1, Pampa2 and Pampa3 are combined with mosaic().
//   3. Per year: base mosaic of all ecoregions, then priority rules, from
//      lowest to highest priority (WINS > LOSES):
//        Altos Andes     > Estepa
//        Chaco Húmedo    > Delta                  [except Formosa → Delta > Chaco H.]
//        Chaco Seco      > Chaco Húmedo
//        Chaco Seco      > Yungas                 [except Salta → Yungas > Chaco Seco]
//        Chaco Seco      > Espinal
//        Espinal         > Delta
//        Estepa          > Bosques Patagónicos    [except Bariloche → Bosques > Estepa]
//        Estepa          > Monte de Llanuras y Mesetas
//        Monte LyM       > Monte de Sierras y Bolsones
//        Monte SyB       > Puna                   [except Jachal → Puna > Monte SyB]
//        Monte SyB       > Yungas
//        Pampa           > Espinal
//   4. National parks rule: class 244 (other hole) inside a park becomes
//      242 (large green space).
//
// INPUT:
//   - MODULE/URBANVEG/VEGINTRAURB_{eco}_v4 of the 18 ecoregions (08-5).
//   - Cities with priority exceptions (LEVEL_2) — same asset as 05-1.
//   - Parks (polygons of urban parks, at least 22 pixels).
//   - Country boundary (export region).
//
// OUTPUT:
//   - MODULE/URBANVEG/VEGINTRAURB_ARG_1985_2025_v4: bands classification_1985
//     ... classification_2025, values 240-248, uint16.
//     240 urban non-vegetated · 241 intra-urban vegetation · 242 large green
//     space (hole) · 243 water (hole) · 244 other (hole) · 245 natural (edge)
//     · 246 water (edge) · 247 non-vegetated (edge) · 248 anthropic (edge).
//
// PREVIOUS STEP: 08-5-intraurban_vegetation.js (every ecoregion)
// NEXT STEP:     08-7-intraurban_vegetation_stats.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// 🔁 REPLACE: Root of your urban asset tree (see docs/assets.md).
var BASE_PATH    = 'projects/YOUR-PROJECT/assets/URBAN/';
var INPUT_FOLDER = BASE_PATH + 'MODULE/URBANVEG/';
var OUTPUT_FOLDER= BASE_PATH + 'MODULE/URBANVEG/';
var OUTPUT_NAME  = 'VEGINTRAURB_ARG_1985_2025_v4';

var SUFIJO_ASSET = '_v4';   // suffix of the per-ecoregion assets (08-5)

var escala = 30;
var years  = ee.List.sequence(1985, 2025, 1).getInfo();

// Ecoregion name → asset-safe slug (same function as 08-4 and 08-5)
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


// ============================================================
// SECTION 2 — STUDY AREA (COUNTRY BOUNDARY, CITIES, PARKS)
// ============================================================
// 🔁 REPLACE: Cities with priority exceptions (FeatureCollection, name in
// LEVEL_2: 'Bariloche', 'Jachal', 'Formosa', 'Salta'). Same asset as 05-1.
var CITIES_ASSET = BASE_PATH + 'AUXILIARY_DATA/VECTOR/overlap_cities';

// 🔁 REPLACE: Urban parks (FeatureCollection of polygons). MapBiomas
// Argentina used parks of at least 22 pixels (Parks_2026_min22px).
var PARKS_ASSET  = BASE_PATH + 'AUXILIARY_DATA/VECTOR/parks';

// 🔁 REPLACE: Country boundary (FeatureCollection of polygons). Public
// alternative: FAO/GAUL/2015/level0 filtered by ADM0_NAME.
var PAIS_ASSET   = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';

var cities = ee.FeatureCollection(CITIES_ASSET);

// 1 inside the named city, 0 elsewhere
var cityMask = function(cityName) {
  return ee.Image(0).byte()
    .paint(cities.filter(ee.Filter.eq('LEVEL_2', cityName)), 1)
    .unmask(0);
};

var maskBariloche = cityMask('Bariloche');
var maskJachal    = cityMask('Jachal');
var maskFormosa   = cityMask('Formosa');
var maskSalta     = cityMask('Salta');

// Parks mask (national rule)
var parks     = ee.FeatureCollection(PARKS_ASSET);
var parksMask = ee.Image(0).byte().paint(parks, 1).unmask(0);


// ============================================================
// SECTION 3 — INPUT DATA: PER-ECOREGION IMAGES (08-5)
// ============================================================
// Value 0 (no class inside the domain) is masked so that it does not win in
// the mosaic over a neighbouring ecoregion with a class.
var cargar = function(ecoName) {
  var img = ee.Image(INPUT_FOLDER + 'VEGINTRAURB_' + ecoToSlug(ecoName) + SUFIJO_ASSET);
  return img.updateMask(img.neq(0));
};

var img_altosandes = cargar('Altos Andes');
var img_bosquesP   = cargar('Bosques Patagónicos');
var img_caymale    = cargar('Campos y Malezales');
var img_chacoH     = cargar('Chaco Húmedo');
var img_chacoS     = cargar('Chaco Seco');
var img_delta      = cargar('Delta e Islas del Paraná');
var img_espinal    = cargar('Espinal');
var img_estepa     = cargar('Estepa Patagónica');
var img_esteros    = cargar('Esteros del Iberá');
var img_islasA     = cargar('Islas del Atlántico Sur');
var img_monteLyM   = cargar('Monte de Llanuras y Mesetas');
var img_monteSyB   = cargar('Monte de Sierras y Bolsones');
var img_puna       = cargar('Puna');
var img_selvaP     = cargar('Selva Paranense');
var img_yungas     = cargar('Yungas');

// Pampa: the three parts combined with mosaic() (where they overlap, the
// first one with valid data wins)
var img_pampa = ee.ImageCollection([
  cargar('Pampa1'),
  cargar('Pampa2'),
  cargar('Pampa3')
]).mosaic();


// ============================================================
// SECTION 4 — PRIORITY RULE
// ============================================================
// Where imgFunciona and imgSobre overlap:
//   → result = imgFunciona (the winner always covers)
//   → inside exceptMask: result = imgSobre (inverted rule)
// Pass null as exceptMask when there is no exception.
var applyRule = function(base, imgFunciona, imgSobre, exceptMask) {
  var overlap = imgFunciona.mask().and(imgSobre.mask());
  var result  = base.where(overlap, imgFunciona);
  if (exceptMask !== null) {
    result = result.where(overlap.and(exceptMask), imgSobre);
  }
  return result;
};


// ============================================================
// SECTION 5 — YEAR-BY-YEAR INTEGRATION
// ============================================================
var im_out = ee.Image([]);

years.forEach(function(year) {
  var band = 'classification_' + year;

  var altosandes = img_altosandes.select(band);
  var bosquesP   = img_bosquesP.select(band);
  var caymale    = img_caymale.select(band);
  var chacoH     = img_chacoH.select(band);
  var chacoS     = img_chacoS.select(band);
  var delta      = img_delta.select(band);
  var espinal    = img_espinal.select(band);
  var estepa     = img_estepa.select(band);
  var esteros    = img_esteros.select(band);
  var islasA     = img_islasA.select(band);
  var monteLyM   = img_monteLyM.select(band);
  var monteSyB   = img_monteSyB.select(band);
  var pampa      = img_pampa.select(band);
  var puna       = img_puna.select(band);
  var selvaP     = img_selvaP.select(band);
  var yungas     = img_yungas.select(band);

  // Step 1: base mosaic
  var base = ee.ImageCollection([
    altosandes, bosquesP, caymale, chacoH, chacoS, delta,
    espinal, estepa, esteros, islasA, monteLyM, monteSyB,
    pampa, puna, selvaP, yungas
  ]).mosaic();

  // Step 2: priority rules (from LOWEST to HIGHEST priority)

  // Rules over Delta
  base = applyRule(base, chacoH,     delta,    maskFormosa);
  base = applyRule(base, espinal,    delta,    null);

  // Rules over Yungas and Puna
  base = applyRule(base, monteSyB,   yungas,   null);
  base = applyRule(base, monteSyB,   puna,     maskJachal);

  // Rules over Monte SyB
  base = applyRule(base, monteLyM,   monteSyB, null);

  // Rules over Bosques Patagónicos and Monte LyM
  base = applyRule(base, estepa,     bosquesP, maskBariloche);
  base = applyRule(base, estepa,     monteLyM, null);

  // Rules over Espinal
  base = applyRule(base, pampa,      espinal,  null);

  // Chaco Seco
  base = applyRule(base, chacoS,     yungas,   maskSalta);
  base = applyRule(base, chacoS,     espinal,  null);
  base = applyRule(base, chacoS,     chacoH,   null);

  // Altos Andes
  base = applyRule(base, altosandes, estepa,   null);

  // Step 3: national parks rule — 244 (other hole) inside a park → 242
  base = base.where(base.eq(244).and(parksMask.eq(1)), 242);

  im_out = im_out.addBands(base.rename(band).toUint16());
});

// Metadata
im_out = im_out
  .set('collection_version', 'Col2')
  .set('product',    'urbanveg-integration')
  .set('strategy',   'ecorregion-priority-rules + pampa-mosaic + parks-rule')
  .set('years',      '1985-2025')
  .set('n_bands',    41)
  .set('parks_rule', '244 -> 242 dentro de Parks_2026_min22px')
  .set('legend',     '240=urb_noveg;241=veg_intra;242=verde_hole;243=agua_hole;' +
                     '244=otros_hole;245=veg_nat_borde;246=agua_borde;' +
                     '247=noveg_borde;248=antropico_borde')
  .set('description','Integración vegetación intraurbana - Argentina - 1985/2025');


// ============================================================
// SECTION 6 — EXPORT
// ============================================================
var region = ee.FeatureCollection(PAIS_ASSET).geometry().bounds();

Export.image.toAsset({
  image:            im_out,
  description:      OUTPUT_NAME,
  // 🔁 REPLACE (via Section 1): assetId uses OUTPUT_FOLDER, your own folder.
  assetId:          OUTPUT_FOLDER + OUTPUT_NAME,
  // 🔁 REPLACE (via Section 2): region = bounding box of the country.
  region:           region,
  scale:            escala,
  maxPixels:        1e13,
  pyramidingPolicy: {'.default': 'mode'}
});
