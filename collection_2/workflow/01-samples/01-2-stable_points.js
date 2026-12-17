// ============================================================
// MapBiomas Argentina · Urban | Script 01-2 — Stratified points on stable classes
// ============================================================
//
// DESCRIPTION:
//   Draws a stratified sample (nSamples points per stable class) on the
//   stable-classes map of 01-1 and tags every point with the region it
//   falls in (Region_id, Region_name). Points outside every region are
//   dropped. These points are the pool for the non-urban samples (01-3).
//
// METHODOLOGY:
//   1. Paint the region polygons into one image with the region id
//      (1 Chaco, 2 Pampa, 3 Atlantic Forest, 4 Monte/Puna/Altos Andes,
//      5 Patagonia).
//   2. Stratified sample of nSamples points per class (reference 1-5).
//   3. Spatial join: read Region_id under each point and add Region_name.
//   4. Drop points with Region_id = 0 (outside every region).
//
// INPUT:
//   - SAMPLES/urban_stable_map_national_c2_85_24_v1 (01-1), band 'reference'.
//   - One FeatureCollection of polygons per region (5 regions).
//
// OUTPUT:
//   - SAMPLES/urban_stable_samples_national_c2_85_24_v1 (points with
//     properties reference, Region_id, Region_name).
//
// PREVIOUS STEP: 01-1-stable_classes_map.js
// NEXT STEP:     01-3-nonurban_samples.js
//
// AUTHORS: Sofia Sarrailhé (original), updated 2025.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// version, coleccion and sufix form the output name read by 01-3; keep
// them consistent across the pipeline.
var version   = 'v1';
var coleccion = '2';
var nSamples  = 10000;   // points per stable class
var sufix     = '_85_24';

// 🔁 REPLACE: Asset folder of this workflow (see docs/assets.md). The
// input of this step (01-1 output) is read from the same folder.
var dirout = 'projects/YOUR-PROJECT/assets/URBAN/SAMPLES';


// ============================================================
// SECTION 2 — STUDY AREA (REGIONS)
// ============================================================
// 🔁 REPLACE: One FeatureCollection of polygons per region (no buffer).
// MapBiomas Argentina used five regions: 1 Chaco, 2 Pampa, 3 Atlantic
// Forest (Bosque Atlántico), 4 Monte/Puna/Altos Andes (Cuyo), 5 Patagonia.
// Replace them with your own regions and update regionMap / regionNames.
var chaco      = ee.FeatureCollection('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/REGIONS/region_1');
var pampa      = ee.FeatureCollection('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/REGIONS/region_2');
var ba         = ee.FeatureCollection('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/REGIONS/region_3');
var patagonia  = ee.FeatureCollection('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/REGIONS/region_5');
var cuyo       = ee.FeatureCollection('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/REGIONS/region_4');

// Region id image used for the spatial join.
// Note: Cuyo corresponds to Monte/Puna/Altos Andes (id=4)
var regionMap = ee.Image(0)
  .paint(chaco,     1)
  .paint(pampa,     2)
  .paint(ba,        3)
  .paint(cuyo,      4)
  .paint(patagonia, 5)
  .rename('Region_id')
  .toByte();

// Region names for the text attribute
var regionNames = ee.Dictionary({
  '1': 'Chaco',
  '2': 'Pampa',
  '3': 'Bosque_Atlantico',
  '4': 'Monte_Puna_AltosAndes',
  '5': 'Patagonia'
});


// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================
// Stable-classes map exported by 01-1 (band 'reference', values 1-5).
var dirsamples = ee.Image(dirout + "/urban_stable_map_national_c2_85_24_v1")


// ============================================================
// SECTION 4 — NATIONAL STRATIFIED SAMPLING
// ============================================================
var training = dirsamples.stratifiedSample({
  scale: 30,
  classBand: 'reference',
  numPoints: 0,
  seed: 1,
  geometries: true,
  classValues: [1, 2, 3, 4, 5],
  classPoints: [nSamples, nSamples, nSamples, nSamples, nSamples]
});


// ============================================================
// SECTION 5 — SPATIAL JOIN: Region_id AND Region_name PER POINT
// ============================================================
var trainingWithRegion = training.map(function(feat) {
  var region_id = regionMap.reduceRegion({
    reducer: ee.Reducer.first(),
    geometry: feat.geometry(),
    scale: 30
  }).get('Region_id');

  // If the point falls outside every region, region_id can be null or 0
  region_id = ee.Algorithms.If(
    ee.Algorithms.IsEqual(region_id, null),
    0,
    region_id
  );

  var region_name = ee.Algorithms.If(
    ee.Number(region_id).eq(0),
    'Sin_region',
    regionNames.get(ee.Number(region_id).int().format('%d'))
  );

  return feat.set({
    'Region_id':   region_id,
    'Region_name': region_name
  });
});

// Drop points without a region
trainingWithRegion = trainingWithRegion.filter(ee.Filter.neq('Region_id', 0));


// ============================================================
// SECTION 6 — EXPORT
// ============================================================
// A table export needs no region. Positional arguments:
// (collection, description, assetId).
Export.table.toAsset(
  trainingWithRegion,
  'urban_stable_samples_national_c' + coleccion + sufix + '_' + version,
  // 🔁 REPLACE (via Section 1): assetId uses dirout, your own asset folder.
  dirout + '/urban_stable_samples_national_c' + coleccion + sufix + '_' + version
);
