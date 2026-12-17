// ============================================================
// MapBiomas Argentina · Urban | Script 01-1 — Stable land-cover classes map (non-urban sample frame)
// ============================================================
//
// DESCRIPTION:
//   Builds a national map of stable classes from an existing annual
//   land-cover map: a pixel is stable when it kept the same class for at
//   least `frecuencia` years. Only the ring between the urban envelope and
//   its buffer is kept, so non-urban samples (01-2, 01-3) are taken close
//   to, but outside, towns.
//
// METHODOLOGY:
//   1. Mask the land-cover map to the envelope buffer ring.
//   2. Remap the MapBiomas classes of every year to 5 groups:
//      1 woody, 2 herbaceous, 3 non-vegetated, 4 water, 5 agriculture
//      (0 = not observed / no class).
//   3. For each group, count the years in that class; keep pixels with
//      count >= frecuencia.
//   4. Combine the 5 frequency masks (first non-null) into one band.
//
// INPUT:
//   - Annual land-cover map, one band per year 'classification_YYYY'
//     (MapBiomas Argentina legend).
//   - Envelope buffer ring (FeatureCollection, property FID_Catego):
//     urban-envelope buffer minus the envelope itself.
//
// OUTPUT:
//   - SAMPLES/urban_stable_map_national_c2_85_24_v1
//     band 'reference' (1-5), int8.
//
// PREVIOUS STEP: none
// NEXT STEP:     01-2-stable_points.js
//
// AUTHORS: Sofia Sarrailhé; updated 2026 by Gonzalo Dieguez Gaviola.
//          Repository: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina).
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// version, coleccion and sufix form the output name read by 01-2; keep
// them consistent across the pipeline.
var version    = 'v1';
var coleccion  = '2';
var frecuencia = 20;   // minimum years with the same class to be "stable"
var sufix      = '_85_24';

// 🔁 REPLACE: Output asset folder of this workflow (see docs/assets.md).
var dirout = 'projects/YOUR-PROJECT/assets/URBAN/SAMPLES';

// --- Period 1985-2024 ---
var anos = [
  '1985','1986','1987','1988','1989','1990','1991','1992','1993','1994',
  '1995','1996','1997','1998','1999','2000','2001','2002','2003','2004',
  '2005','2006','2007','2008','2009','2010','2011','2012','2013','2014',
  '2015','2016','2017','2018','2019','2020','2021','2022','2023','2024'
];
var freq_lim = frecuencia;  // 20 out of 40 years


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================

// 🔁 REPLACE: Envelope buffer ring (FeatureCollection of polygons) with a
// numeric property 'FID_Catego'. It is the buffer around the urban
// envelope minus the envelope itself (see docs/assets.md). No public
// equivalent: build it from your own urban envelope.
var envolventeBuffer = ee.FeatureCollection(
  'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/envelope_buffer_ring')

// 🔁 REPLACE: bounding box of your study area (here: Argentina).
var Argentina = ee.Geometry.BBox(-73.6, -55.1, -53.6, -21.8)


// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================

// 🔁 REPLACE: Annual land-cover map with one band per year named
// 'classification_YYYY' and MapBiomas legend codes.
// Public alternative (Argentina, 1985-2024):
//   ee.Image('projects/mapbiomas-public/assets/argentina/lulc/collection2/mapbiomas_argentina_collection2_integration_v3')
// Legend: https://argentina.mapbiomas.org/codigos-de-la-leyenda/
var colecao = ee.Image('projects/YOUR-PROJECT/assets/ANCILLARY_DATA/lulc_collection');


// ============================================================
// SECTION 4 — MASK TO THE ENVELOPE BUFFER RING
// ============================================================
var i_msk_envolventeBuffer = envolventeBuffer.reduceToImage(['FID_Catego'], ee.Reducer.first());
var colecao_masked = colecao.updateMask(i_msk_envolventeBuffer);


// ============================================================
// SECTION 5 — RECLASSIFICATION (MapBiomas Collection 2 -> 5 groups)
// ============================================================
// Woody (1):         3=Closed forest, 4=Open forest, 6=Flooded forest,
//                    9=Forest plantation, 66=Closed shrubland, 77=Open shrubland
// Herbaceous (2):    11=Flooded herbaceous, 12=Herbaceous, 15=Pasture,
//                    63=Shrub/herbaceous mosaic, 73=Peatland
// Non-vegetated (3): 24=Urban areas, 25=Other non-vegetated
// Water (4):         33=Rivers/lakes, 34=Permanent ice/snow
// Agriculture (5):   18=Agriculture, 19=Temporary crops, 36=Perennial crops,
//                    21=Mosaic of uses
// Mask (0):          27=Not observed
// Adapt the table if your land-cover map uses other codes.
var fromClasses = [3, 4, 6, 9, 66, 77, 11, 12, 15, 63, 73, 24, 25, 33, 34, 18, 19, 36, 21, 27];
var toClasses   = [1, 1, 1, 1,  1,  1,  2,  2,  2,  2,  2,  3,  3,  4,  4,  5,  5,  5,  5,  0];

// Remapped annual collection
var colList = ee.List([]);

for (var i = 0; i < anos.length; i++) {
  var ano = anos[i];
  var colflor = colecao_masked
    .select('classification_' + ano)
    .remap(fromClasses, toClasses);
  colList = colList.add(colflor.int8());
}

var collection = ee.ImageCollection(colList);


// ============================================================
// SECTION 6 — FREQUENCY ANALYSIS (stable pixels per class)
// ============================================================
var classFrequency = {'1': freq_lim, '2': freq_lim, '3': freq_lim, '4': freq_lim, '5': freq_lim};

var getFrenquencyMask = function(classId) {
  var classIdInt = parseInt(classId, 10);

  var frequency = collection.map(function(image) {
    return image.eq(classIdInt);
  }).reduce(ee.Reducer.sum());

  var frequencyMask = frequency
    .gte(classFrequency[classId])
    .multiply(classIdInt)
    .toByte();

  frequencyMask = frequencyMask.mask(frequencyMask.eq(classIdInt));

  return frequencyMask.rename('frequency').set('class_id', classId);
};

// Reference map: first stable class found for each pixel
var frequencyMasks = ee.ImageCollection.fromImages(
  Object.keys(classFrequency).map(getFrenquencyMask)
);

var referenceMap = frequencyMasks
  .reduce(ee.Reducer.firstNonNull())
  .rename('reference')
  .clip(Argentina)
  .toInt8();


// ============================================================
// SECTION 7 — EXPORT
// ============================================================
Export.image.toAsset({
  image: referenceMap,
  description: 'urban_stable_map_national_c' + coleccion + sufix + '_' + version,
  // 🔁 REPLACE (via Section 1): assetId uses dirout, your own asset folder.
  assetId: dirout + '/urban_stable_map_national_c' + coleccion + sufix + '_' + version,
  scale: 30,
  pyramidingPolicy: {'.default': 'mode'},
  maxPixels: 1e13,
  // 🔁 REPLACE (via Section 2): region = bounding box of your study area.
  region: Argentina
});
