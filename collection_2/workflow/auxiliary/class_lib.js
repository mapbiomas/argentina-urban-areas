// ============================================================================
// MapBiomas Argentina · Urban | Module — Random Forest classifier (probability output)
// ============================================================================
//   getFeatureSpace(image, samples): samples the mosaic bands at the training points.
//   classifying(bands, samples, ntree, image): trains smileRandomForest in
//   PROBABILITY mode (minLeafPopulation 5) and returns urban probability 0-100 (byte).
//
// Loaded with require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/class_lib.js').
// ============================================================================

// ============================================================
// CLASS LIB - Random Forest training and classification
// ============================================================
// FILE TYPE: library script for the Google Earth Engine Code Editor
//   (it lives in a GEE repository and is loaded from other scripts with require()).
// PURPOSE:
//     - getFeatureSpace: extracts, for each sample (training point), the
//       values of every band of the image (mosaic + indices).
//     - classifying: trains a Random Forest in PROBABILITY mode on those
//       samples and classifies the whole image, returning the probability
//       (0-100) of the target class.
// USAGE:
//   var classLib = require('users/YOUR-GEE-USERNAME/YOUR-REPO:workflow/auxiliary/class_lib.js');
//   var probImage = classLib.classifying(bandList, trainingFC, 100, imageToClassify);
// ============================================================

//Training sample preparation
function getFeatureSpace (image, samples){

  var samplesWithProperties = image.sampleRegions({
    collection:samples,
    scale:30,
    geometries:true,
    tileScale:16
    });

  return ee.FeatureCollection(samplesWithProperties);

}

function classifying (bands, samples, ntree, image_class){

  var classifier = ee.Classifier.smileRandomForest({
    numberOfTrees: ntree,
    minLeafPopulation: 5,
    // seed:143,
  })
  .train({
    'features':samples,
    'classProperty':'value',
    // 'classProperty':'class',
    'inputProperties':bands
  })
  .setOutputMode('PROBABILITY')

  var classified = image_class.classify(classifier);
  
  return classified.multiply(100).byte();

}; 



////////////////////////////////////////////////////////////
exports.classifying = classifying;
exports.getFeatureSpace = getFeatureSpace;
