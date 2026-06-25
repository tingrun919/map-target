// tests/simplify.test.js
"use strict";

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

var SimplifyTests = {
  testStraightLine: function() {
    var line = [[0,0],[1,0],[2,0],[3,0],[4,0],[5,0]];
    var result = Exporter.douglasPeucker(line, 0.1);
    assert(result.length === 2, '直线应简化为2点, 实际: ' + result.length);
    assert(result[0][0] === 0, '首点 x=0');
    assert(result[1][0] === 5, '末点 x=5');
    return true;
  },

  testPreserveCorner: function() {
    var line = [[0,0],[1,0],[2,0],[2,1],[2,2]];
    var result = Exporter.douglasPeucker(line, 0.1);
    assert(result.length >= 3, '拐点应保留');
    return true;
  },

  testToleranceZero: function() {
    var line = [[0,0],[1,1],[2,2]];
    var result = Exporter.douglasPeucker(line, 0);
    assert(result.length === line.length, 'tolerance=0 应保留所有点');
    return true;
  },

  runAll: function() {
    var tests = ['testStraightLine', 'testPreserveCorner', 'testToleranceZero'];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) { passed++; console.log('✅ ' + tests[i]); }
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
