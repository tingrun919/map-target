// js/export.js
"use strict";

function escapeHtml(text) {
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

var Exporter = {

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 显示所有多边形
    MapModule.addGeoJSON(map, AppState.features, {
      fillColor: '#34a853', fillOpacity: 0.2, strokeColor: '#34a853', strokeWeight: 2
    });

    // 缩放到所有要素范围
    var allCoords = [];
    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var coords = features[i].geometry.coordinates[0];
      for (var j = 0; j < coords.length; j++) {
        allCoords.push({lng: coords[j][0], lat: coords[j][1]});
      }
    }
    if (allCoords.length > 0) {
      MapModule.fitBounds(map, allCoords);
    }

    // 更新摘要
    Exporter.updateSummary();

    // 绑定导出按钮
    document.getElementById('export-btn').addEventListener('click', Exporter.download);

    // 绑定名称输入
    document.getElementById('export-name').addEventListener('input', function() {
      var name = this.value;
      for (var i = 0; i < AppState.features.features.length; i++) {
        AppState.features.features[i].properties.name = name;
      }
    });
  },

  updateSummary: function() {
    var features = AppState.features.features;
    var summary = document.getElementById('export-summary');
    var totalVertices = 0;
    var html = '<p>共 <strong>' + features.length + '</strong> 个多边形要素</p><ul>';

    for (var i = 0; i < features.length; i++) {
      var coords = features[i].geometry.coordinates[0];
      var simplified = Exporter.simplify(coords, 5000);

      var area = Exporter.calculateArea(simplified);
      var perimeter = Exporter.calculatePerimeter(simplified);

      features[i].properties.area = Math.round(area);
      features[i].properties.perimeter = Math.round(perimeter);
      totalVertices += simplified.length;

      html += '<li>' + escapeHtml(features[i].properties.name || '未命名') +
        ': ' + simplified.length + ' 顶点, ' +
        Math.round(area) + '㎡, ' + Math.round(perimeter) + 'm</li>';
    }
    html += '</ul><p>总顶点数: ' + totalVertices + '</p>';
    summary.innerHTML = html;
  },

  simplify: function(coords, maxPoints) {
    if (coords.length <= maxPoints) return coords.slice();

    var result = coords;
    var lo = 0, hi = 0.01;
    var maxIter = 20;

    for (var iter = 0; iter < maxIter; iter++) {
      var mid = (lo + hi) / 2;
      var simplified = Exporter.douglasPeucker(coords, mid);
      if (simplified.length <= maxPoints) {
        result = simplified;
        hi = mid;
      } else {
        lo = mid;
      }
      if (hi - lo < 0.000001) break;
    }

    return result;
  },

  douglasPeucker: function(points, epsilon) {
    if (points.length < 3) return points.slice();

    var maxDist = 0, maxIdx = 0;
    var first = points[0], last = points[points.length - 1];

    for (var i = 1; i < points.length - 1; i++) {
      var dist = Exporter.perpendicularDistance(points[i], first, last);
      if (dist > maxDist) {
        maxDist = dist;
        maxIdx = i;
      }
    }

    if (maxDist > epsilon) {
      var left = Exporter.douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
      var right = Exporter.douglasPeucker(points.slice(maxIdx), epsilon);
      return left.slice(0, -1).concat(right);
    } else {
      return [first, last];
    }
  },

  perpendicularDistance: function(point, lineStart, lineEnd) {
    var dx = lineEnd[0] - lineStart[0];
    var dy = lineEnd[1] - lineStart[1];
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.sqrt(Math.pow(point[0] - lineStart[0], 2) + Math.pow(point[1] - lineStart[1], 2));
    }
    var t = ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    var projX = lineStart[0] + t * dx;
    var projY = lineStart[1] + t * dy;
    return Math.sqrt(Math.pow(point[0] - projX, 2) + Math.pow(point[1] - projY, 2));
  },

  calculateArea: function(coords) {
    var area = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var latRad = (coords[i][1] + coords[i+1][1]) / 2 * Math.PI / 180;
      var lngScale = 111320 * Math.cos(latRad);
      var latScale = 111320;

      area += coords[i][0] * lngScale * coords[i+1][1] * latScale;
      area -= coords[i+1][0] * lngScale * coords[i][1] * latScale;
    }
    return Math.abs(area) / 2;
  },

  calculatePerimeter: function(coords) {
    var perimeter = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var dlat = (coords[i+1][1] - coords[i][1]) * Math.PI / 180;
      var dlng = (coords[i+1][0] - coords[i][0]) * Math.PI / 180;
      var a = Math.sin(dlat/2) * Math.sin(dlat/2) +
              Math.cos(coords[i][1] * Math.PI/180) * Math.cos(coords[i+1][1] * Math.PI/180) *
              Math.sin(dlng/2) * Math.sin(dlng/2);
      perimeter += 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
    return perimeter;
  },

  download: function() {
    // 创建深拷贝并在导出时进行简化，避免修改原始数据
    var exportFeatures = JSON.parse(JSON.stringify(AppState.features));
    for (var i = 0; i < exportFeatures.features.length; i++) {
      var coords = exportFeatures.features[i].geometry.coordinates[0];
      var simplified = Exporter.simplify(coords, 5000);
      exportFeatures.features[i].geometry.coordinates[0] = simplified;
      exportFeatures.features[i].properties.area = Math.round(Exporter.calculateArea(simplified));
      exportFeatures.features[i].properties.perimeter = Math.round(Exporter.calculatePerimeter(simplified));
    }
    var geojson = JSON.stringify(exportFeatures, null, 2);
    var blob = new Blob([geojson], {type: 'application/geo+json'});
    var url = URL.createObjectURL(blob);

    var a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('export-name').value || '标注导出') + '.geojson';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
};
