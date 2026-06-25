// tests/affine.test.js
"use strict";

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

var AffineTests = {

  testCompute2Point: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    assert(m !== null, '矩阵不应为空');
    assert(Math.abs(m[0] - 0.01) < 0.001, 'a 应为 0.01, 实际: ' + m[0]);
    assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100, 实际: ' + m[2]);
    assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30, 实际: ' + m[5]);
    return true;
  },

  testCompute3Point: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 200, lat: 30},
      {imageX: 0, imageY: 100, lng: 100, lat: 130}
    ];
    var m = Affine.computeMatrix(points);
    assert(m !== null, '矩阵不应为空');
    assert(Math.abs(m[0] - 1) < 0.001, 'a 应为 1');
    assert(Math.abs(m[1]) < 0.001, 'b 应为 0');
    assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100');
    assert(Math.abs(m[3]) < 0.001, 'd 应为 0');
    assert(Math.abs(m[4] - 1) < 0.001, 'e 应为 1');
    assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30');
    return true;
  },

  testImageToGeo: function() {
    var m = [1, 0, 100, 0, 1, 30];
    var geo = Affine.imageToGeo(50, 25, m);
    assert(geo.lng === 150, 'lng 应为 150');
    assert(geo.lat === 55, 'lat 应为 55');
    return true;
  },

  testGeoToImage: function() {
    var m = [1, 0, 100, 0, 1, 30];
    var img = Affine.geoToImage(150, 55, m);
    assert(img.imageX === 50, 'imageX 应为 50');
    assert(img.imageY === 25, 'imageY 应为 25');
    return true;
  },

  testInsufficientPoints: function() {
    assert(Affine.computeMatrix(null) === null, 'null 应返回 null');
    assert(Affine.computeMatrix([]) === null, '空数组应返回 null');
    assert(Affine.computeMatrix([{imageX:0,imageY:0,lng:0,lat:0}]) === null, '1个点应返回 null');
    return true;
  },

  testTooClosePoints: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 0.000001, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    assert(m === null, '两点过近应返回 null');
    return true;
  },

  testRotation: function() {
    // 旋转变换：dy != 0 的 2 点
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 100, lng: 101, lat: 31}
    ];
    var m = Affine.computeMatrix(points);
    assert(m !== null, '旋转矩阵不应为空');
    // 斜率为 1 的线段旋转后应保持 a ≈ e, b ≈ -d
    assert(Math.abs(m[0] - m[4]) < 0.001, '旋转变换 a 应 ≈ e');
    assert(Math.abs(m[1] + m[3]) < 0.001, '旋转变换 b 应 ≈ -d');
    // 原点偏移
    assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100');
    assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30');
    // 往返验证
    var geo = Affine.imageToGeo(100, 100, m);
    assert(Math.abs(geo.lng - 101) < 0.001, '旋转 lng 应为 101');
    assert(Math.abs(geo.lat - 31) < 0.001, '旋转 lat 应为 31');
    return true;
  },

  test4PointLeastSquares: function() {
    // 4 个点构成矩形，最小二乘应精确拟合
    var points = [
      {imageX: 0,   imageY: 0,   lng: 100, lat: 30},
      {imageX: 100, imageY: 0,   lng: 200, lat: 30},
      {imageX: 0,   imageY: 100, lng: 100, lat: 130},
      {imageX: 100, imageY: 100, lng: 200, lat: 130}
    ];
    var m = Affine.computeMatrix(points);
    assert(m !== null, '4 点矩阵不应为空');
    assert(Math.abs(m[0] - 1) < 0.001, 'a 应为 1');
    assert(Math.abs(m[4] - 1) < 0.001, 'e 应为 1');
    assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100');
    assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30');
    // 多余点不影响拟合精度
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var geo = Affine.imageToGeo(p.imageX, p.imageY, m);
      assert(Math.abs(geo.lng - p.lng) < 0.001, '4 点 lng 拟合偏差');
      assert(Math.abs(geo.lat - p.lat) < 0.001, '4 点 lat 拟合偏差');
    }
    return true;
  },

  testRoundTrip: function() {
    // 往返测试：imageToGeo 再 geoToImage 应回到原点
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 200, imageY: 0, lng: 102, lat: 30},
      {imageX: 0, imageY: 150, lng: 100, lat: 33}
    ];
    var m = Affine.computeMatrix(points);
    assert(m !== null, '往返矩阵不应为空');

    var testPts = [
      {imageX: 0, imageY: 0},
      {imageX: 100, imageY: 50},
      {imageX: 200, imageY: 150},
      {imageX: 50, imageY: 100}
    ];
    for (var i = 0; i < testPts.length; i++) {
      var tx = testPts[i].imageX, ty = testPts[i].imageY;
      var geo = Affine.imageToGeo(tx, ty, m);
      var back = Affine.geoToImage(geo.lng, geo.lat, m);
      assert(Math.abs(back.imageX - tx) < 0.001, '往返 imageX 偏差: ' + back.imageX + ' vs ' + tx);
      assert(Math.abs(back.imageY - ty) < 0.001, '往返 imageY 偏差: ' + back.imageY + ' vs ' + ty);
    }
    return true;
  },

  runAll: function() {
    var tests = [
      'testCompute2Point', 'testCompute3Point', 'testImageToGeo',
      'testGeoToImage', 'testInsufficientPoints', 'testTooClosePoints',
      'testRotation', 'test4PointLeastSquares', 'testRoundTrip'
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
