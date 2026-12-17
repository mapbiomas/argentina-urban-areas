// ============================================================
// MapBiomas Argentina · Urban | Script 01-4 — Urban training samples per ecoregion and period
// ============================================================
//
// DESCRIPTION:
//   Selects urban training samples for three reference periods (1985, 2005,
//   2020) from candidate urban points. Points are clipped to the urban
//   envelope, assigned to an ecoregion and sampled to the target size per
//   ecoregion. All samples get class = 1. Together with the non-urban
//   samples of 01-3 they train the classifier (02).
//
// METHODOLOGY:
//   1. Tag the candidate points of each period with class = 1 and periodo.
//   2. Keep the points inside the urban envelope; add a random column.
//   3. Spatial join with the ecoregions: property 'ecorregion'.
//   4. Per ecoregion, take half of targetUrbano[eco] from group B
//      (grid_code 7-10, highly built-up) and fill the rest from group A
//      (grid_code 2-6). If group B has too few points, group A fills the gap.
//
// INPUT:
//   - Candidate urban points, one asset per period (1985, 2005, 2020), with
//     an integer property 'grid_code' (2-10, degree of urbanization).
//   - Urban envelope (FeatureCollection of polygons).
//   - Ecoregions (FeatureCollection, name in property LEVEL_2).
//
// OUTPUT:
//   - SAMPLES/urban_samples_1985, urban_samples_2005, urban_samples_2020
//     (points, class = 1, properties periodo, ecorregion, grid_code).
//
// PREVIOUS STEP: 01-3-nonurban_samples.js
// NEXT STEP:     02-1-complementary_samples_test.js (optional) or
//                02-2-export_probabilities.js
//
// AUTHORS: Luna Schteingart.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
var PROP_NOMBRE_ECO   = 'LEVEL_2'; // property holding the ecoregion name
var SEED = 42; // Fixed seed → reproducible samples

// Quota of urban samples per ecoregion (5,757 in total). Keys must match the
// ecoregion names in PROP_NOMBRE_ECO; use your own names and quotas.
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
  'Pampa':                        2286,
  'Puna':                           14,
  'Selva Paranense':               145,
  'Yungas':                        207,
  'Islas del Atlántico Sur':         2
});

// This script exports a pool of MULTIPLICADOR times the quota. 02-1 and 02-2
// draw the training samples of each ecoregion from that pool.
var MULTIPLICADOR = 3;

// 🔁 REPLACE: Output asset folder of this workflow (see docs/assets.md).
var basePath = 'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/';


// ============================================================
// SECTION 2 — STUDY AREA (ECOREGIONS AND URBAN ENVELOPE)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons) with the name in
// the property set in PROP_NOMBRE_ECO. Use the same asset as in 01-3.
// Public alternative: ee.FeatureCollection('RESOLVE/ECOREGIONS/2017')
// (name: 'ECO_NAME'; then update PROP_NOMBRE_ECO and targetUrbano).
var PATH_ECORREGIONES = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/ecoregions_16';

// 🔁 REPLACE: Urban envelope (FeatureCollection of polygons): the area that
// can hold urban settlements in any year of the series. Only candidate
// points inside it are used. No public equivalent; build it from your own
// settlement data (e.g. a buffer around GHSL built-up areas).
var envolvente = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/urban_envelope'
);


// ============================================================
// SECTION 3 — INPUT DATA: CANDIDATE URBAN POINTS
// ============================================================
// 🔁 REPLACE: Candidate urban points, one FeatureCollection per period, with
// an integer property 'grid_code' (2-10) giving the degree of
// urbanization. MapBiomas Argentina derived them from the Global Human
// Settlement Layer (GHSL; available in GEE under JRC/GHSL/P2023A/...).
var urbano85 = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/urban_candidates_1985'
).map(function(f) { return f.set({'class': 1, 'periodo': 1985}); });

// 🔁 REPLACE: same as above, candidate points for 2005.
var urbano05 = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/urban_candidates_2005'
).map(function(f) { return f.set({'class': 1, 'periodo': 2005}); });

// 🔁 REPLACE: same as above, candidate points for 2020.
var urbano20 = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/SAMPLES/urban_candidates_2020'
).map(function(f) { return f.set({'class': 1, 'periodo': 2020}); });


// ============================================================
// SECTION 4 — ASSIGN EACH SAMPLE TO AN ECOREGION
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

var ecoList = targetUrbano.keys();


// ============================================================
// SECTION 5 — SAMPLING PER ECOREGION (50% group B, rest group A)
// ============================================================
function procesarYmuestrearUrbano(fcCruda) {
  // 1. Filter by envelope and add a random column
  var fcFiltrada = fcCruda
    .filterBounds(envolvente.geometry())
    .randomColumn('_rand', SEED);

  // 2. Add the ecoregion
  var fcConEco = addEcoregion(fcFiltrada);

  // 3. 50/50 sampling by grid_code
  // Each ecoregion gets its target number of samples: 50% from group B
  // (grid_code 7-10) and the rest from group A (grid_code 2-6). If group B
  // cannot reach 50% (even using all of it), group A fills the rest. In
  // practice all group B samples are usually used and still do not reach
  // 50% of the target.
  var sampled = ee.FeatureCollection(
    ecoList.map(function(eco) {
      eco = ee.String(eco);

      var nTotal = ee.Number(targetUrbano.get(eco)).multiply(MULTIPLICADOR).int();
      var nMitad = nTotal.divide(2).ceil().int();

      var ecoUrb = fcConEco.filter(ee.Filter.eq('ecorregion', eco));

      var grupoA = ecoUrb.filter(ee.Filter.rangeContains('grid_code', 2, 6)).sort('_rand');
      var grupoB = ecoUrb.filter(ee.Filter.rangeContains('grid_code', 7, 10)).sort('_rand');

      var tomadosB = grupoB.limit(nMitad);
      var nA = nMitad.add(nMitad.subtract(tomadosB.size()).max(0));
      var tomadosA = grupoA.limit(nA);

      return tomadosA.merge(tomadosB);
    })
  ).flatten();

  return sampled;
}

// Apply the function to each period
var sampledUrbano85 = procesarYmuestrearUrbano(urbano85);
var sampledUrbano05 = procesarYmuestrearUrbano(urbano05);
var sampledUrbano20 = procesarYmuestrearUrbano(urbano20);


// ============================================================
// SECTION 6 — EXPORT (3 separate assets, one per period)
// ============================================================
// Table exports need no region. 🔁 REPLACE (via Section 1): assetId uses
// basePath, your own asset folder.
Export.table.toAsset({
  collection:  sampledUrbano85,
  description: 'urban_samples_1985',
  // 🔁 REPLACE (via Section 1): assetId uses basePath (read by 02-1 / 02-2).
  assetId:     basePath + 'urban_samples_1985'
});

Export.table.toAsset({
  collection:  sampledUrbano05,
  description: 'urban_samples_2005',
  // 🔁 REPLACE (via Section 1): assetId uses basePath (read by 02-1 / 02-2).
  assetId:     basePath + 'urban_samples_2005'
});

Export.table.toAsset({
  collection:  sampledUrbano20,
  description: 'urban_samples_2020',
  // 🔁 REPLACE (via Section 1): assetId uses basePath (read by 02-1 / 02-2).
  assetId:     basePath + 'urban_samples_2020'
});
