"use strict";

var Editing = {
  currentFeatureIndex: 0,
  vertexMarkers: [],
  snapThreshold: 15,

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 显示提取的多边形
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    MapModule.fitBounds(map, corners);

    // 叠加半透明图片
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));
    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {opacity: 0.3});
    map.addOverLay(imgOverlay);

    // 显示所有多边形
    Editing.drawAllPolygons();

    // 默认选中第一个
    if (AppState.features.features.length > 0) {
      Editing.selectFeature(0);
    }

    // 绑定按钮
    document.getElementById('add-vertex-btn').addEventListener('click', Editing.addVertex);
    document.getElementById('delete-vertex-btn').addEventListener('click', Editing.deleteVertex);
    document.getElementById('delete-polygon-btn').addEventListener('click', Editing.deleteCurrentPolygon);

    // 绑定选中多边形事件：点击地图空白处切换选中
    Editing.bindPolygonClick();

    document.getElementById('next-btn').disabled = false;

    // 预构建边图，避免 snapToEdge 中的竞态条件
    Editing.buildEdgeMap();
  },

  drawAllPolygons: function() {
    var map = AppState.mapInstance;
    MapModule.clearOverlays(map);

    // 重新叠加图片
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));
    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {opacity: 0.3});
    map.addOverLay(imgOverlay);

    // 绘制多边形
    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var isSelected = (i === Editing.currentFeatureIndex);
      MapModule.addGeoJSON(map, {type:'FeatureCollection', features:[features[i]]}, {
        fillColor: isSelected ? '#ff6b35' : '#1a73e8',
        fillOpacity: isSelected ? 0.3 : 0.15,
        strokeColor: isSelected ? '#ff6b35' : '#1a73e8',
        strokeWeight: isSelected ? 3 : 2
      });
    }

    // 绘制当前选中多边形的顶点
    Editing.showVertices();
  },

  showVertices: function() {
    var map = AppState.mapInstance;
    for (var i = 0; i < Editing.vertexMarkers.length; i++) {
      map.removeOverLay(Editing.vertexMarkers[i]);
    }
    Editing.vertexMarkers = [];

    var feature = AppState.features.features[Editing.currentFeatureIndex];
    if (!feature) return;

    var coords = feature.geometry.coordinates[0];

    for (var i = 0; i < coords.length - 1; i++) {
      var marker = Editing.createVertexMarker(coords[i][0], coords[i][1], i);
      Editing.vertexMarkers.push(marker);
    }
  },

  createVertexMarker: function(lng, lat, index) {
    var map = AppState.mapInstance;
    var circle = new T.Circle(new T.LngLat(lng, lat), 8, {
      color: '#1a73e8',
      fillColor: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 1
    });
    map.addOverLay(circle);
    circle._vertexIndex = index;

    // 拖拽支持
    Editing.enableDrag(circle);

    return circle;
  },

  enableDrag: function(circle) {
    var map = AppState.mapInstance;
    var container = map.getContainer();
    var isDragging = false;

    circle.addEventListener('mousedown', function(e) {
      isDragging = true;
      e.stopPropagation();
    });

    container.addEventListener('mousemove', function(e) {
      if (!isDragging) return;
      var rect = container.getBoundingClientRect();
      var lngLat = map.containerPointToLngLat(new T.Point(e.clientX - rect.left, e.clientY - rect.top));

      // 智能吸附
      var snapped = Editing.snapToEdge(lngLat.getLng(), lngLat.getLat());
      if (snapped) {
        lngLat = new T.LngLat(snapped.lng, snapped.lat);
      }

      circle.setLngLat(lngLat);

      // 更新 GeoJSON 数据
      var idx = circle._vertexIndex;
      var coords = AppState.features.features[Editing.currentFeatureIndex].geometry.coordinates[0];
      coords[idx] = [lngLat.getLng(), lngLat.getLat()];

      if (idx === 0) {
        coords[coords.length - 1] = [lngLat.getLng(), lngLat.getLat()];
      }
    });

    container.addEventListener('mouseup', function() {
      if (isDragging) {
        isDragging = false;
        Editing.drawAllPolygons();
      }
    });
  },

  snapToEdge: function(lng, lat) {
    var imgPt = Affine.geoToImage(lng, lat, AppState.transformMatrix);
    if (!imgPt) return null;

    var threshold = Editing.snapThreshold;
    var x = Math.round(imgPt.imageX), y = Math.round(imgPt.imageY);

    if (!AppState._edgeMap) return null;

    var bestX = x, bestY = y, bestDist = threshold * threshold;
    var edgeData = AppState._edgeMap;

    for (var dy = -threshold; dy <= threshold; dy++) {
      for (var dx = -threshold; dx <= threshold; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= edgeData.width || ny >= edgeData.height) continue;

        var idx = (ny * edgeData.width + nx) * 4;
        if (edgeData.data[idx] > 128) {
          var dist = dx * dx + dy * dy;
          if (dist < bestDist) {
            bestDist = dist;
            bestX = nx;
            bestY = ny;
          }
        }
      }
    }

    if (bestX === x && bestY === y) return null;

    return Affine.imageToGeo(bestX, bestY, AppState.transformMatrix);
  },

  buildEdgeMap: function() {
    var img = new Image();
    img.onerror = function() { console.error('图片加载失败'); };
    img.onload = function() {
      var canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      var src = cv.matFromImageData(imageData);
      var gray = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

      var edges = new cv.Mat();
      cv.Canny(gray, edges, 50, 150);

      var edgeCanvas = document.createElement('canvas');
      edgeCanvas.width = edges.cols;
      edgeCanvas.height = edges.rows;
      cv.imshow(edgeCanvas, edges);
      AppState._edgeMap = edgeCanvas.getContext('2d').getImageData(0, 0, edgeCanvas.width, edgeCanvas.height);

      src.delete(); gray.delete(); edges.delete();
    };
    img.src = AppState.image.dataUrl;
  },

  selectFeature: function(index) {
    Editing.currentFeatureIndex = index;
    Editing.drawAllPolygons();
    var name = AppState.features.features[index].properties.name;
    document.getElementById('edit-hint').textContent = '编辑: ' + name + ' | 拖拽顶点移动，接近边界线时自动吸附';
  },

  bindPolygonClick: function() {
    var map = AppState.mapInstance;
    map.addEventListener('click', function(e) {
      var clickLng = e.lnglat.getLng();
      var clickLat = e.lnglat.getLat();

      for (var i = 0; i < AppState.features.features.length; i++) {
        if (i === Editing.currentFeatureIndex) continue;
        var coords = AppState.features.features[i].geometry.coordinates[0];
        if (Editing.pointInPolygon(clickLng, clickLat, coords)) {
          Editing.selectFeature(i);
          return;
        }
      }
    });
  },

  pointInPolygon: function(lng, lat, coords) {
    var inside = false;
    for (var i = 0, j = coords.length - 1; i < coords.length; j = i++) {
      var xi = coords[i][0], yi = coords[i][1];
      var xj = coords[j][0], yj = coords[j][1];
      if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  },

  addVertex: function() {
    var feature = AppState.features.features[Editing.currentFeatureIndex];
    if (!feature) return;
    var coords = feature.geometry.coordinates[0];

    var maxDist = 0, maxIdx = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var d = Math.pow(coords[i+1][0] - coords[i][0], 2) + Math.pow(coords[i+1][1] - coords[i][1], 2);
      if (d > maxDist) { maxDist = d; maxIdx = i; }
    }

    var midLng = (coords[maxIdx][0] + coords[maxIdx+1][0]) / 2;
    var midLat = (coords[maxIdx][1] + coords[maxIdx+1][1]) / 2;
    coords.splice(maxIdx + 1, 0, [midLng, midLat]);

    Editing.drawAllPolygons();
  },

  deleteVertex: function() {
    alert('请点击要删除的顶点后再调用此功能');
  },

  deleteCurrentPolygon: function() {
    if (AppState.features.features.length <= 1) {
      alert('至少保留一个多边形');
      return;
    }
    AppState.features.features.splice(Editing.currentFeatureIndex, 1);
    Editing.currentFeatureIndex = Math.min(Editing.currentFeatureIndex, AppState.features.features.length - 1);
    Editing.drawAllPolygons();
  }
};
