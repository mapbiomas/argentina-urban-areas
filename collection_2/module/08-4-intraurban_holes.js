// ============================================================
// MapBiomas Argentina · Urban | Script 08-4 — Intra-urban holes (vector, per ecoregion)
// ============================================================
//
// DESCRIPTION:
//   First step of the intra-urban vegetation product. For one ecoregion,
//   vectorizes the urban patches of every year and extracts their interior
//   rings ("holes": non-urban areas fully enclosed by the urban patch).
//   All years go into one FeatureCollection, each hole with its year.
//
// METHODOLOGY:
//   1. Domain = search area ∩ ecoregion.
//   2. For each year: urban pixels (class 24) → polygons (reduceToVectors,
//      8-connected, 30 m, EPSG:4326).
//   3. Every interior ring of every polygon becomes a hole feature. Strict
//      topology: no size or shape filter.
//   4. Attributes: year, area_m2, area_ha, eco.
//
// INPUT:
//   - Final urban map (06-6), bands classification_1985 ... classification_2025.
//   - Ecoregions (name in LEVEL_2) and search area.
//
// OUTPUT:
//   - MODULE/URBANVEG/HOLES/HOLES_GEE_{eco}_1985_2025 (FeatureCollection).
//
// HOW TO RUN: once per ecoregion (ECO_NAME). Large ecoregions (Pampa2,
//   Buenos Aires metropolitan area) can take several hours. If the export
//   fails for size, run it in blocks of years (e.g. 1985-1995, 1996-2005,
//   2006-2015, 2016-2025) and merge the blocks into one asset.
//
// PREVIOUS STEP: 06-6-renabap_mask.js
// NEXT STEP:     08-5-intraurban_vegetation.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// 🔁 REPLACE: Root of your urban asset tree (see docs/assets.md).
var BASE_PATH = 'projects/YOUR-PROJECT/assets/URBAN/';

// Output folder of this step
var HOLES_FOLDER = BASE_PATH + 'MODULE/URBANVEG/HOLES/';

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

// Ecoregion name → asset-safe slug (spaces and non-ASCII characters → '_')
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
// SECTION 2 — STUDY AREA (ECOREGION ∩ SEARCH AREA)
// ============================================================
// 🔁 REPLACE: Ecoregions (FeatureCollection of polygons, name in ECO_FIELD).
var PATH_ECOREGIONES = BASE_PATH + 'AUXILIARY_DATA/VECTOR/ecoregions';

// 🔁 REPLACE: Search area (FeatureCollection of polygons), the same one used in 02.
var PATH_SEARCH_AREA = 'projects/YOUR-PROJECT/assets/URBAN/AUXILIARY_DATA/VECTOR/search_area';

var ecorregiones = ee.FeatureCollection(PATH_ECOREGIONES);
var ecoGeom = ecorregiones.filter(ee.Filter.eq(ECO_FIELD, ECO_NAME)).geometry();
var searchArea = ee.FeatureCollection(PATH_SEARCH_AREA);
var domain = searchArea.geometry().intersection(ecoGeom, 100);


// ============================================================
// SECTION 3 — INPUT DATA: FINAL URBAN MAP
// ============================================================
// 🔁 REPLACE: Final urban map exported by 06-6 (class 24 = urban).
var URBAN_FINAL = BASE_PATH + 'CLASSIFICATION/FILTERS/urban_TF4masked_r1_1985_2025_v2';

var urban = ee.Image(URBAN_FINAL);


// ============================================================
// SECTION 4 — HOLES OF ONE YEAR
// ============================================================
// `year` is a JavaScript string ('1985'), so it can be concatenated.
function holesDeAnio(year) {
  var urb = urban.select('classification_' + year).eq(URBAN_VALUE).selfMask();

  var manchas = urb.reduceToVectors({
    geometry: domain,
    scale: escala,
    crs: 'EPSG:4326',
    geometryType: 'polygon',
    eightConnected: true,
    maxPixels: 1e10,
    bestEffort: false,
    tileScale: 4
  });

  // Interior rings of every urban patch
  var holes = ee.FeatureCollection(manchas.map(function(feature) {
    var geom = feature.geometry();
    var partes = geom.geometries();

    var holesPorParte = partes.map(function(parte) {
      var poly = ee.Geometry(parte);
      var anillos = ee.List(poly.coordinates());
      var interiores = anillos.slice(1);

      return interiores.map(function(anillo) {
        var holeGeom = ee.Geometry.Polygon(
          ee.List([anillo]), 'EPSG:4326', false
        );
        return ee.Feature(holeGeom);
      });
    });

    return ee.FeatureCollection(ee.List(holesPorParte).flatten());
  })).flatten();

  // Attributes (no id; GEE assigns it)
  return holes.map(function(f) {
    var areaM2 = f.geometry().area({maxError: 1});
    return f.set({
      'year': parseInt(year, 10), // number, so 08-5 can filter by year
      'area_m2': areaM2.round(),
      'area_ha': areaM2.divide(1e4),
      'eco': ECO_NAME
    });
  });
}


// ============================================================
// SECTION 5 — ALL YEARS IN ONE COLLECTION
// ============================================================
var listaDeColecciones = YEARS.map(function(y) {
  return holesDeAnio(y);
});

var todas = ee.FeatureCollection(listaDeColecciones).flatten();


// ============================================================
// SECTION 6 — EXPORT (one asset per ecoregion)
// ============================================================
var assetName = 'HOLES_GEE_' + ecoToSlug(ECO_NAME) + '_1985_2025';
var assetId = HOLES_FOLDER + assetName;

Export.table.toAsset({
  collection: todas,
  description: assetName,
  // 🔁 REPLACE (via Section 1): assetId uses HOLES_FOLDER, your own folder.
  // Table export: no region (the geometry is the domain of Section 2).
  assetId: assetId
});
