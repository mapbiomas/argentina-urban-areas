// ============================================================
// MapBiomas Argentina · Urban | Script 06-1 — Spatial filter on the national map
// ============================================================
//
// DESCRIPTION:
//   Applies a morphological spatial filter to every year of the national
//   urban map (05-1): groups adjacent patches, fills holes and removes
//   isolated pixels.
//
// METHODOLOGY (on the binary urban mask, value 24 -> 1):
//   1. Morphological closing (focal_max -> focal_min, radius 1): groups
//      nearby patches.
//   2. Hole filling: non-urban areas inside urban with < nPix pixels -> urban.
//   3. Morphological opening (radius 1): smooths edges.
//   4. Noise removal: isolated urban patches <= noise_max pixels -> non-urban.
//   5. Back to 24 / 0, restoring 27 (not observed) where the input was 27.
//
// INPUT:
//   - PREFILTER_CLASSIFICATION/urban_prefilter_integrated_mosaic (05-1),
//     values 24 / 0 / 27.
//   - Country boundary (export region).
//
// OUTPUT:
//   - FILTERS/urban_spatial_filter_r1_1985_2025_v2: bands
//     classification_1985 ... classification_2025 (24 / 0 / 27), byte.
//
// PREVIOUS STEP: 05-1-national_integration.js
// NEXT STEP:     06-2-TF1_consistency.js
//
// AUTHORS: MapBiomas Argentina Urban team.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// output_version is part of the output name read by 06-2; keep it
// consistent across the filter chain.
var params = {
  collection_id: '2',
  output_version: '2',
  description: 'Urban spatial filter - Urban Areas Collection 2',
  territory: 'ARGENTINA',
  source: 'MAPBIOMAS ARGENTINA',
  theme: 'Urban Area',
  urban_value: 24,
  no_obs_value: 27,
  scale: 30,
  maxPixels: 1e13,
  nPix: 60,        // minimum urban area for hole filling
  noise_max: 5     // isolated urban components <= 5 px → removed
};

// Closing radius in pixels (1 = 3x3 window)
var CLOSE_RADIUS = 1;

// Years (bands) to process
var listYears = ee.List.sequence(1985, 2025, 1).getInfo();

// 🔁 REPLACE: CLASSIFICATION folder of this workflow (see docs/assets.md).
// The input (05-1) and output (FILTERS/) folders hang from it.
var BASE = 'projects/YOUR-PROJECT/assets/URBAN/CLASSIFICATION/';
var input_asset = BASE + 'PREFILTER_CLASSIFICATION/urban_prefilter_integrated_mosaic';
var output_path = BASE + 'FILTERS/';


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// 🔁 REPLACE: Country boundary (FeatureCollection), used as export region.
// Public alternative: ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pais_asset = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';


// ============================================================
// SECTION 3 — INPUT DATA: NATIONAL MAP (05-1)
// ============================================================
var integrada = ee.Image(input_asset);


// ============================================================
// SECTION 4 — SPATIAL FILTER (morphological)
// ============================================================
var applySpatialFilter = function(image, closeRadius) {
  // image: binary 0/1 (1 = urban); closeRadius: closing radius (step 1)
  var closeKernel = ee.Kernel.circle({radius: closeRadius});
  var openKernel  = ee.Kernel.circle({radius: 1}); // opening is always light (=1)

  // 1. Morphological closing → GROUPS nearby patches (radius = closeRadius)
  image = image.unmask(0)
    .focal_max({iterations: 1, kernel: closeKernel})
    .focal_min({iterations: 1, kernel: closeKernel});

  // 2. Hole filling (non-urban surrounded by urban, area < nPix → urban)
  var image_pixelcount_inverted = image.remap([0, 1], [1, 0])
    .selfMask()
    .connectedPixelCount(params.nPix, true);

  image = image.where(image_pixelcount_inverted.lt(params.nPix), 1)
    .reproject({crs: 'EPSG:4326', scale: params.scale});

  // 3. Morphological opening (smooth edges)
  image = image.focal_min({iterations: 1, kernel: openKernel})
    .focal_max({iterations: 1, kernel: openKernel});

  // 4. Noise removal → REMOVES what is still isolated after grouping
  var image_pixel_count = image.selfMask().connectedPixelCount();
  image = image.where(image_pixel_count.lte(params.noise_max), 0)
    .reproject({crs: 'EPSG:4326', scale: params.scale});

  return image;
};


// ============================================================
// SECTION 5 — RECLASSIFICATION (binary -> 24/0/27, keeping not observed)
// ============================================================
var reclassImage = function(image_original, image_filtered) {
  // image_original: 24/0/27 ; image_filtered: 0/1
  image_original = image_original.unmask(params.no_obs_value);
  var image_24 = image_filtered.remap([0, 1], [0, params.urban_value]);
  // where the original was 27 (not observed) → restore 27
  var image = image_24.where(image_original.eq(params.no_obs_value), params.no_obs_value);
  return image;
};


// ============================================================
// SECTION 6 — BAND-BY-BAND PROCESSING 
// ============================================================
var processYear = function(year, closeRadius) {
  var band = 'classification_' + year;
  var original = integrada.select(band);                 // 24/0/27
  var urbanBin = original.eq(params.urban_value).unmask(0); // 1 urban, 0 other
  var filtered = applySpatialFilter(urbanBin, closeRadius);
  return reclassImage(original, filtered).rename(band).toByte();
};

var buildImage = function(closeRadius) {
  var im = ee.Image([]);
  listYears.forEach(function(year) {
    im = im.addBands(processYear(year, closeRadius));
  });
  return im.set({
    'collection_id': params.collection_id,
    'version': params.output_version,
    'territory': params.territory,
    'theme': params.theme,
    'source': params.source,
    'filter_type': 'spatial_filter',
    'description': params.description,
    'years': '1985-2025',
    'n_bands': listYears.length,
    'close_radius': closeRadius,
    'min_urban_area_px': params.nPix,
    'noise_removal_px': params.noise_max,
    'urban_value': params.urban_value,
    'no_obs_value': params.no_obs_value,
    'system:time_start': ee.Date.fromYMD(listYears[0], 1, 1).millis(),
    'system:time_end': ee.Date.fromYMD(listYears[listYears.length - 1], 12, 31).millis()
  });
};


// ============================================================
// SECTION 7 — EXPORT
// ============================================================
// Export region: bounding box of the country boundary (Section 2).
var region = ee.FeatureCollection(pais_asset).geometry().bounds();

var im_out = buildImage(CLOSE_RADIUS);
var output_name = 'urban_spatial_filter_r' + CLOSE_RADIUS + '_1985_2025_v' + params.output_version;

Export.image.toAsset({
  image: im_out,
  description: output_name,
  // 🔁 REPLACE (via Section 1): assetId uses output_path, your own folder.
  assetId: output_path + output_name,
  // 🔁 REPLACE (via Section 2): region = your study area.
  region: region,
  scale: params.scale,
  maxPixels: params.maxPixels,
  pyramidingPolicy: {'.default': 'mode'}
});
