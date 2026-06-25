// tests/affine.test.js
var AffineTests = {

  testCompute2Point: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m !== null, '矩阵不应为空');
    console.assert(Math.abs(m[0] - 0.01) < 0.001, 'a 应为 0.01, 实际: ' + m[0]);
    console.assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100, 实际: ' + m[2]);
    console.assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30, 实际: ' + m[5]);
    return true;
  },

  testCompute3Point: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 200, lat: 30},
      {imageX: 0, imageY: 100, lng: 100, lat: 130}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m !== null, '矩阵不应为空');
    console.assert(Math.abs(m[0] - 1) < 0.001, 'a 应为 1');
    console.assert(Math.abs(m[1]) < 0.001, 'b 应为 0');
    console.assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100');
    console.assert(Math.abs(m[3]) < 0.001, 'd 应为 0');
    console.assert(Math.abs(m[4] - 1) < 0.001, 'e 应为 1');
    console.assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30');
    return true;
  },

  testImageToGeo: function() {
    var m = [1, 0, 100, 0, 1, 30];
    var geo = Affine.imageToGeo(50, 25, m);
    console.assert(geo.lng === 150, 'lng 应为 150');
    console.assert(geo.lat === 55, 'lat 应为 55');
    return true;
  },

  testGeoToImage: function() {
    var m = [1, 0, 100, 0, 1, 30];
    var img = Affine.geoToImage(150, 55, m);
    console.assert(img.imageX === 50, 'imageX 应为 50');
    console.assert(img.imageY === 25, 'imageY 应为 25');
    return true;
  },

  testInsufficientPoints: function() {
    console.assert(Affine.computeMatrix(null) === null, 'null 应返回 null');
    console.assert(Affine.computeMatrix([]) === null, '空数组应返回 null');
    console.assert(Affine.computeMatrix([{imageX:0,imageY:0,lng:0,lat:0}]) === null, '1个点应返回 null');
    return true;
  },

  testTooClosePoints: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 0.000001, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m === null, '两点过近应返回 null');
    return true;
  },

  runAll: function() {
    var tests = [
      'testCompute2Point', 'testCompute3Point', 'testImageToGeo',
      'testGeoToImage', 'testInsufficientPoints', 'testTooClosePoints'
    ];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) {
          passed++;
          console.log('✅ ' + tests[i]);
        }
      } catch (e) {
        failed++;
        console.error('❌ ' + tests[i] + ': ' + e.message);
      }
    }
    console.log('---');
    console.log(passed + ' passed, ' + failed + ' failed');
    return failed === 0;
  }
};
