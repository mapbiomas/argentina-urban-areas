// ============================================================
// MapBiomas Argentina · Urban | Script 05-1 — National integration of ecoregion maps
// ============================================================
//
// DESCRIPTION:
//   Merges the binary maps of all ecoregions (04-1) into one national
//   multiband image (1985-2025, 41 bands). Where two ecoregions overlap, a
//   priority table decides which one wins, with city exceptions taken from
//   a polygon layer.
//
// METHODOLOGY:
//   1. Load every ecoregion map and mask value 27 (not observed).
//   2. Join the three Pampa parts in a mosaic (the first part with valid data
//      wins).
//   3. For each year: base mosaic of all ecoregions, then apply the priority
//      rules (WINS > OVER), from the lowest to the highest priority of the
//      WINS side, so the highest rule prevails in triple overlaps:
//        Altos Andes  > Estepa
//        Chaco Húmedo > Delta            [exc. Formosa   -> Delta wins]
//        Chaco Seco   > Chaco Húmedo
//        Chaco Seco   > Yungas           [exc. Salta     -> Yungas wins]
//        Chaco Seco   > Espinal
//        Espinal      > Delta
//        Estepa       > Bosques Patag.   [exc. Bariloche -> Bosques wins]
//        Estepa       > Monte de Llanuras y Mesetas
//        Monte LyM    > Monte de Sierras y Bolsones
//        Monte SyB    > Puna             [exc. Jachal    -> Puna wins]
//        Monte SyB    > Yungas
//        Pampa        > Espinal
//   4. Stack the years and export.
//
// INPUT:
//   - PREFILTER_CLASSIFICATION/PREFILTER_URBAN_{slug} of every ecoregion (04-1).
//   - Overlap cities (polygons, name in LEVEL_2): Bariloche, Jachal,
//     Formosa, Salta.
//   - Country boundary (export region).
//
// OUTPUT:
//   - PREFILTER_CLASSIFICATION/urban_prefilter_integrated_mosaic:
//     bands classification_1985 ... classification_2025
//     (24 urban, 0 non-urban, masked where no ecoregion has data).
//
// NOTE: the ecoregion list and priority rules are those of Argentina. For
//   other regions edit the loadEco(...) calls and the applyRule(...) sequence.
//
// PREVIOUS STEP: 04-1-threshold_binarization.js
// NEXT STEP:     06-1-spatial_filter.js
//
// AUTHORS: MapBiomas Argentina Urban team.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// 🔁 REPLACE: Input folder (04-1 output) and output folder in your own
// asset tree (see docs/assets.md).
var input_path   = "projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/PREFILTER_CLASSIFICATION";
var output_path  = "projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/PREFILTER_CLASSIFICATION";
// Output name, read by 06-1
var output_name  = "urban_prefilter_integrated_mosaic";

var escala = 30;
// Years (bands) to integrate; must match the bands of 04-1.
var years  = ee.List.sequence(1985, 2025, 1).getInfo();

// ============================================================
// SECTION 2 — STUDY AREA (COUNTRY AND EXCEPTION CITIES)
// ============================================================
// 🔁 REPLACE: Cities where a priority rule is inverted (FeatureCollection
// of polygons, name in LEVEL_2). Only needed if you use exceptions.
var cities_asset = "projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/overlap_cities";
// 🔁 REPLACE: Country boundary (FeatureCollection), used as export region.
// Public alternative: ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pais_asset   = "projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary";


// ============================================================
// SECTION 3 — INPUT DATA: ECOREGION MAPS (04-1)
// ============================================================

var lp = input_path + '/';

// Masks value 27 (not observed) in every band of an image
var mask27 = function(img) { return img.updateMask(img.neq(27)); };

// Asset name of each ecoregion = output of 04-1 (PREFILTER_URBAN_<slug>)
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
var loadEco = function(ecoName) {
  return mask27(ee.Image(lp + 'PREFILTER_URBAN_' + ecoToSlug(ecoName)));
};

var img_altosandes = loadEco('Altos Andes');
var img_bosquesP   = loadEco('Bosques Patagónicos');
var img_caymale    = loadEco('Campos y Malezales');
var img_chacoH     = loadEco('Chaco Húmedo');
var img_chacoS     = loadEco('Chaco Seco');
var img_delta      = loadEco('Delta e Islas del Paraná');
var img_espinal    = loadEco('Espinal');
var img_estepa     = loadEco('Estepa Patagónica');
var img_esteros    = loadEco('Esteros del Iberá');
var img_islasA     = loadEco('Islas del Atlántico Sur');
var img_monteLyM   = loadEco('Monte de Llanuras y Mesetas');
var img_monteSyB   = loadEco('Monte de Sierras y Bolsones');
var img_puna       = loadEco('Puna');
var img_selvaP     = loadEco('Selva Paranense');
var img_yungas     = loadEco('Yungas');

// Pampa: mosaic of the 3 parts; in overlaps, the first one with valid data
// (0 or 24) wins.
var pampaParts = ee.ImageCollection([
  loadEco('Pampa1'),
  loadEco('Pampa2'),
  loadEco('Pampa3'),
]);
var img_pampa = pampaParts.mosaic();


// ============================================================
// SECTION 4 — CITY EXCEPTION MASKS
// ============================================================

var cities = ee.FeatureCollection(cities_asset);

// Image with 1 inside the city polygon, 0 outside
var cityMask = function(cityName) {
  return ee.Image().paint(
    cities.filter(ee.Filter.eq('LEVEL_2', cityName)), 1
  ).unmask(0);
};

var maskBariloche = cityMask('Bariloche');
var maskJachal    = cityMask('Jachal');
var maskFormosa   = cityMask('Formosa');
var maskSalta     = cityMask('Salta');


// ============================================================
// SECTION 5 — PRIORITY RULE FUNCTION
// ============================================================

// Where imgFunciona and imgSobre overlap:
//   → result = value of imgFunciona (the WINS side always covers)
//   → inside exceptMask: result = value of imgSobre (inverted rule)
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
// SECTION 6 — YEAR-BY-YEAR INTEGRATION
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

  // ── Step 1: base mosaic (covers the whole country, no priority rules) ──
  // Overlaps not covered by the table keep the first valid value.
  var base = ee.ImageCollection([
    altosandes, bosquesP, caymale, chacoH, chacoS, delta,
    espinal, estepa, esteros, islasA, monteLyM, monteSyB,
    pampa, puna, selvaP, yungas
  ]).mosaic();

  // ── Step 2: priority rules ────────────────────────────────────────────────────
  // Order: from LOWEST to HIGHEST priority of the WINS side.

  // — Rules over Delta (lowest node of its chain) —
  base = applyRule(base, chacoH,     delta,    maskFormosa);   // Chaco Húmedo > Delta  [exc. Formosa]
  base = applyRule(base, espinal,    delta,    null);          // Espinal > Delta

  // — Rules over Yungas and Puna —
  base = applyRule(base, monteSyB,   yungas,   null);          // Monte SyB > Yungas
  base = applyRule(base, monteSyB,   puna,     maskJachal);    // Monte SyB > Puna      [exc. Jachal]

  // — Rules over Monte SyB —
  base = applyRule(base, monteLyM,   monteSyB, null);          // Monte LyM > Monte SyB

  // — Rules over Bosques Patagónicos and Monte LyM —
  base = applyRule(base, estepa,     bosquesP, maskBariloche); // Estepa > Bosques P.   [exc. Bariloche]
  base = applyRule(base, estepa,     monteLyM, null);          // Estepa > Monte LyM

  // — Rules over Espinal —
  base = applyRule(base, pampa,      espinal,  null);          // Pampa > Espinal

  // — Chaco Seco (high priority, applied last so it prevails) —
  base = applyRule(base, chacoS,     yungas,   maskSalta);     // Chaco Seco > Yungas   [exc. Salta]
  base = applyRule(base, chacoS,     espinal,  null);          // Chaco Seco > Espinal
  base = applyRule(base, chacoS,     chacoH,   null);          // Chaco Seco > Chaco Húmedo

  // — Altos Andes (highest of its chain, applied last) —
  base = applyRule(base, altosandes, estepa,   null);          // Altos Andes > Estepa

  im_out = im_out.addBands(base.rename(band));
});


// ============================================================
// SECTION 7 — METADATA
// ============================================================

im_out = im_out
  .set('collection_version', 'Col2')
  .set('product',    'urban-integration-prefilter')
  .set('strategy',   'pampa-mosaic')
  .set('years',      '1985-2025')
  .set('n_bands',    41)
  .set('description','Urban prefilter integration - Argentina - 1985/2025 - Pampa: mosaic (mask27)');


// ============================================================
// SECTION 8 — EXPORT
// ============================================================

var region = ee.FeatureCollection(pais_asset).geometry().bounds();

Export.image.toAsset({
  image:            im_out,
  description:      output_name,
  // 🔁 REPLACE (via Section 1): assetId uses output_path, your own folder.
  assetId:          output_path + '/' + output_name,
  // 🔁 REPLACE (via Section 2): region = bounding box of the country boundary.
  region:           region,
  scale:            escala,
  maxPixels:        100000000000,
  pyramidingPolicy: {'.default': 'mode'},
});
