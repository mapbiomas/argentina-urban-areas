// ============================================================
// MapBiomas Argentina · Urban | Script 01-3 — Non-urban training samples per ecoregion
// ============================================================
//
// DESCRIPTION:
//   Assigns each stable point of 01-2 to an ecoregion and keeps a target
//   number of non-urban samples per ecoregion (targetNoUrbano), split
//   evenly among the five stable classes. All samples get class = 0.
//   Together with the urban samples of 01-4 they train the classifier (02).
//
// METHODOLOGY:
//   1. Tag the stable points with class = 0 and a random column (fixed seed).
//   2. Spatial join with the ecoregions: property 'ecorregion'.
//   3. For each ecoregion, take targetNoUrbano[eco] points: an equal quota
//      per stable class (1-5); the remainder goes to the first classes.
//
// INPUT:
//   - SAMPLES/urban_stable_samples_national_c2_85_24_v1 (01-2).
//   - Ecoregions (FeatureCollection, name in property LEVEL_2).
//
// OUTPUT:
//   - SAMPLES/nonurban_samples_v1 (points, class = 0, property 'ecorregion').
//
// PREVIOUS STEP: 01-2-stable_points.js
// NEXT STEP:     01-4-urban_samples.js
//
// AUTHORS: Luna Schteingart.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
var PROP_NOMBRE_ECO   = 'LEVEL_2'; // property holding the ecoregion name
var SEED = 42; // Fixed seed → reproducible samples

// Target number of non-urban samples per ecoregion. These are the values
// used by MapBiomas Argentina (proportional to the urban area of each
// ecoregion). Keys must match the ecoregion names in PROP_NOMBRE_ECO; use
// your own names and targets.
// Pampa is one ecoregion here; 02 splits its samples among Pampa1, Pampa2 and
// Pampa3 by location.
var targetNoUrbano = ee.Dictionary({
  'Altos Andes':                    36,
  'Bosques Patagónicos':           226,
  'Campos y Malezales':            159,
  'Chaco Húmedo':                  369,
  'Chaco Seco':                   2130,
  'Delta e Islas del Paraná':      539,
  'Espinal':                      1220,
  'Estepa Patagónica':             333,
  'Esteros del Iberá':              92,
  'Monte de Llanuras y Mesetas':  1004,
  'Monte de Sierras y Bolsones':   394,
  'Pampa':                        3528,
  'Puna':                           47,
  'Selva Paranense':               359,
  'Yungas':                        443,
  'Islas del Atlántico Sur':         24

});

var CLASSES = ee.List([1, 2, 3, 4, 5]);
var N_CLASSES = 5;


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons) with the name of
// each ecoregion in the property set in PROP_NOMBRE_ECO. MapBiomas
// Argentina used the 16 national ecoregions (LEVEL_2). Public alternative:
//   ee.FeatureCollection('RESOLVE/ECOREGIONS/2017') (name: 'ECO_NAME';
//   then update PROP_NOMBRE_ECO and the keys of targetNoUrbano).
var PATH_ECORREGIONES = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions_16';


// ============================================================
// SECTION 3 — INPUT DATA: STABLE POINTS (01-2)
// ============================================================
// 🔁 REPLACE: Output of 01-2 in your asset folder (see docs/assets.md).
var noUrbano = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/urban_stable_samples_national_c2_85_24_v1'
).map(function(f) { return f.set({'class': 0, 'periodo': 'stable'}); })
 .randomColumn('_rand', SEED);


// ============================================================
// SECTION 4 — SPATIAL JOIN WITH ECOREGIONS
// ============================================================
var ecorregiones = ee.FeatureCollection(PATH_ECORREGIONES);

var spatialFilter = ee.Filter.intersects({
  leftField: '.geo', rightField: '.geo', maxError: 10
});

var joinSaveFirst = ee.Join.saveFirst({matchKey: 'eco_match'});

function addEcoregion(fc) {
  var joined = joinSaveFirst.apply(fc, ecorregiones, spatialFilter);
  return joined.map(function(f) {
    var ecoName = ee.Feature(f.get('eco_match')).get(PROP_NOMBRE_ECO);
    return f.set('ecorregion', ecoName).set('eco_match', null);
  });

}

var noUrbanoEco = addEcoregion(noUrbano);

var ecoList = targetNoUrbano.keys();


// ============================================================
// SECTION 5 — NON-URBAN SAMPLING PER ECOREGION
// ============================================================
// Each ecoregion gets its target number of non-urban samples, with an
// equal quota per class (reference 1-5).
var sampledNoUrbano = ee.FeatureCollection(
  ecoList.map(function(eco) {
    eco = ee.String(eco);
    var total = ee.Number(targetNoUrbano.get(eco)).int();
    var base  = total.divide(N_CLASSES).floor();   // quota per class
    var resto = total.mod(N_CLASSES);              // remainder to distribute

    var ecoFC = noUrbanoEco.filter(ee.Filter.eq('ecorregion', eco));

    var porClase = CLASSES.map(function(c) {
      c = ee.Number(c);
      // the first 'resto' classes get 1 extra sample
      var idx  = CLASSES.indexOf(c);
      var extra = ee.Number(ee.Algorithms.If(idx.lt(resto), 1, 0));
      var n     = base.add(extra).int();

      return ecoFC
        .filter(ee.Filter.eq('reference', c))
        .sort('_rand')
        .limit(n);
    });

    return ee.FeatureCollection(porClase).flatten();
  })
).flatten();


// ============================================================
// SECTION 6 — EXPORT
// ============================================================
// A table export needs no region.
Export.table.toAsset({
  collection:  sampledNoUrbano,
  description: 'nonurban_samples_v1',
  // 🔁 REPLACE: Update assetId to your own GEE asset folder (read by 02-1 / 02-2).
  assetId:     'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/nonurban_samples_v1'

});
