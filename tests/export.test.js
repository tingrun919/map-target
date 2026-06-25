// tests/export.test.js
"use strict";

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

var ExportTests = {
  testGeoJSONStructure: function() {
    var fc = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[[100,30],[101,30],[101,31],[100,31],[100,30]]] },
        properties: { id: 'test', name: 'test', area: 0, perimeter: 0 }
      }]
    };
    assert(fc.type === 'FeatureCollection', '顶层应为 FeatureCollection');
    assert(fc.features.length === 1, '应有 1 个要素');
    assert(fc.features[0].geometry.type === 'Polygon', '几何类型应为 Polygon');
    assert(fc.features[0].geometry.coordinates[0].length === 5, '应闭合(5点)');
    assert(
      fc.features[0].geometry.coordinates[0][0][0] ===
      fc.features[0].geometry.coordinates[0][4][0],
      '首尾经度应相同'
    );
    return true;
  },

  testDouglasPeucker: function() {
    var line = [[0,0],[0.5,0.1],[1,0],[1.5,-0.1],[2,0]];
    var result = Exporter.douglasPeucker(line, 0.2);
    assert(result.length <= line.length, '抽稀后点数应 ≤ 原始');
    assert(result[0][0] === 0 && result[0][1] === 0, '首点应保留');
    assert(result[result.length-1][0] === 2, '末点应保留');
    return true;
  },

  testSimplifyMaxPoints: function() {
    var line = [];
    for (var i = 0; i < 100; i++) {
      line.push([i * 0.01, 0]);
    }
    line.push([1, 0]);
    var result = Exporter.simplify(line, 10);
    assert(result.length <= 10, '抽稀后应 ≤ 10 点, 实际: ' + result.length);
    return true;
  },

  testCalculateArea: function() {
    var square = [[100,0],[101,0],[101,1],[100,1],[100,0]];
    var area = Exporter.calculateArea(square);
    assert(area > 11000 && area < 14000, '面积应在合理范围, 实际: ' + area);
    return true;
  },

  testCalculatePerimeter: function() {
    var square = [[100,0],[101,0],[101,1],[100,1],[100,0]];
    var perimeter = Exporter.calculatePerimeter(square);
    assert(perimeter > 350000 && perimeter < 450000, '周长应在合理范围, 实际: ' + perimeter);
    return true;
  },

  runAll: function() {
    var tests = [
      'testGeoJSONStructure', 'testDouglasPeucker',
      'testSimplifyMaxPoints', 'testCalculateArea', 'testCalculatePerimeter'
    ];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) {
          passed++;
          console.log('✅ ' + tests[i]);
        }
      } catch(e) {
        failed++;
        console.error('❌ ' + tests[i] + ': ' + e.message);
      }
    }
    console.log('---');
    console.log(passed + ' passed, ' + failed + ' failed');
    return failed === 0;
  }
};
