// ============================================================================
// MapBiomas Argentina · Urban | Module — Landsat pre-processing
// ============================================================================
//   applyScaleFactors (Collection 2 SR scale/offset) and maskClouds_QA (QA_PIXEL
//   cloud and shadow bits).
//
// Loaded with require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/preProcessing_lib.js').
// ============================================================================

// ============================================================
// PRE-PROCESSING LIB - Radiometric scaling and cloud masks
// ============================================================
// FILE TYPE: library script for the Google Earth Engine Code Editor
//   (it lives in a GEE repository and is loaded from other scripts with require()).
// PURPOSE:
//   Functions mapped over a Landsat ImageCollection BEFORE computing indices
//   or building the mosaic:
//     - applyScaleFactors: converts Landsat Collection 2 SR DN to
//       reflectance (official USGS scale/offset).
//     - maskClouds_QA / maskClouds_Raw: cloud and cloud-shadow mask from the
//       QA_PIXEL band (Collection 2, SR or Raw/TOA).
//     - maskClouds_BQA / maskL_toa: variants for the Collection 1 BQA band
//       (Raw/TOA), used for older images.
// USAGE:
//   var preProcess = require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/preProcessing_lib.js');
//   collection.map(preProcess.maskClouds_QA).map(preProcess.applyScaleFactors);
// ============================================================

//// Function to Scaling factors - SR ////
exports.applyScaleFactors = function (image) {
  var opticalBands = image.select('SR_B.').multiply(0.0000275).add(-0.2);
  return image.addBands(opticalBands, null, true);
};


//// Function to Mask clouds - SR ////
exports.maskClouds_QA = function (image) {
  // Bits 4 and 3 are cloud shadow and cloud, respectively.
  var cloudShadowBitMask = (1 << 4);
  var cloudsBitMask = (1 << 3);
  // Get the pixel QA band.
  var qa = image.select("QA_PIXEL");
  // Both flags should be set to zero, indicating clear conditions.
  var mask = qa.bitwiseAnd(cloudShadowBitMask).eq(0)
                 .and(qa.bitwiseAnd(cloudsBitMask).eq(0));
  return image.updateMask(mask);
};

 
//// Function to Mask clouds - Raw ////
function getQABits (image, start, end, newName) {
    // Compute the bits we need to extract.
    var pattern = 0;
    for (var i = start; i <= end; i++) {
       pattern += Math.pow(2, i);
    }
    // Return a single band image of the extracted QA bits, giving the band
    // a new name.
    return image.select([0], [newName])
                  .bitwiseAnd(pattern)
                  .rightShift(start);
}

function cloud_shadows(image) {
  // Select the QA band.
  var QA = image.select(['BQA']);
  // Get the internal_cloud_algorithm_flag bit.
  return getQABits(QA, 7,8, 'Cloud_shadows');
  // Return an image masking out cloudy areas.
}

function clouds (image) {
  // Select the QA band.
  var QA = image.select(['BQA']);
  // Get the internal_cloud_algorithm_flag bit.
  return getQABits(QA, 4,4, 'Cloud').neq(1);// Return an image masking out cloudy areas.
}

exports.maskClouds_BQA = function (image) {
  var cs = cloud_shadows(image);
  var c = clouds(image);
  image = image.updateMask(cs);
  return image.updateMask(c);
}

// Function to mask clouds using the quality band of Landsat 8.
exports.maskL_toa = function(image) {
  var qa = image.select('QA_PIXEL');
  /// Check that the cloud bit is off.
  // See https://www.usgs.gov/media/files/landsat-8-9-olitirs-collection-2-level-1-data-format-control-book
  var mask = qa.bitwiseAnd(1 << 3).eq(0);
  return image.updateMask(mask);
};

// Function - Mask clouds - Raw
// Landsat Collection 2 QA Bitmask
  exports.maskClouds_Raw = function (image) {
    return image.updateMask(image.select('QA_PIXEL').bitwiseAnd(parseInt('11010', 2)).eq(0));
  };
