// js/editing.js
"use strict";

var Editing = {
  currentFeatureIndex: 0,
  selectedVertexIndex: -1,  // 当前选中的顶点索引，-1=未选中
  vertexMarkers: [],
  snapThreshold: 15,
  imageOverlay: null,

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    MapModule.fitBounds(map, corners);

    Editing.imageOverlay = MapModule.createImageOverlay(
      map, AppState.image.dataUrl, AppState.image.width, AppState.image.height,
      corners, {opacity: 0.3}
    );

    // 合并过近的顶点（消除直角处双点）
    if (AppState.features.features.length > 0) {
      var merged = 0;
      for (var fi = 0; fi < AppState.features.features.length; fi++) {
        merged += Editing.mergeCloseVertices(AppState.features.features[fi], 10);
      }
      if (merged > 0) {
        console.log('已自动合并 ' + merged + ' 个过近顶点');
      }
    }

    Editing.drawAllPolygons();

    if (AppState.features.features.length > 0) {
      Editing.selectFeature(0);
    }

    // 地图点击：空白处→添加顶点 / 多边形内→切换选中
    Editing.bindMapClick();

    // 删除按钮
    document.getElementById('delete-polygon-btn').onclick = Editing.deleteCurrentPolygon;

    // 透明度滑块
    var opacitySlider = document.getElementById('edit-opacity-slider');
    if (opacitySlider) {
      opacitySlider.value = 30;
      opacitySlider.oninput = function() {
        if (Editing.imageOverlay) {
          Editing.imageOverlay.setOpacity(parseInt(this.value) / 100);
        }
      };
    }

    document.getElementById('next-btn').disabled = false;

    // 预构建边图
    Editing.buildEdgeMap();
  },

  // ========== 顶点合并 ==========

  /**
   * 合并距离过近的相邻顶点，取中点
   * @param {number} minDistMeters - 最小距离（米），低于此距离的相邻顶点合并
   * @returns {number} 合并次数
   */
  mergeCloseVertices: function(feature, minDistMeters) {
    var coords = feature.geometry.coordinates[0];
    var merged = 0;
    // 多轮合并直到没有可合并的
    for (var round = 0; round < 5; round++) {
      var changed = false;
      for (var i = 0; i < coords.length - 1; i++) {
        var d = Editing.haversineDistance(
          coords[i][0], coords[i][1],
          coords[i + 1][0], coords[i + 1][1]
        );
        if (d < minDistMeters) {
          // 合并为两点中点
          var midLng = (coords[i][0] + coords[i + 1][0]) / 2;
          var midLat = (coords[i][1] + coords[i + 1][1]) / 2;
          coords.splice(i, 2, [midLng, midLat]);
          // 如果合并的是首尾，同步更新
          if (i === 0) {
            coords[coords.length - 1] = [midLng, midLat];
          }
          merged++;
          changed = true;
          break; // 重新开始本轮
        }
      }
      if (!changed) break;
    }
    return merged;
  },

  haversineDistance: function(lng1, lat1, lng2, lat2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },

  // ========== 绘制 ==========

  drawAllPolygons: function() {
    var map = AppState.mapInstance;
    MapModule.clearOverlays(map);

    // 重新叠加图片（保持透明度）
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    var opacity = 0.3;
    if (Editing.imageOverlay) {
      // 保持当前透明度
      Editing.imageOverlay = MapModule.createImageOverlay(
        map, AppState.image.dataUrl, AppState.image.width, AppState.image.height,
        corners, {opacity: 0.3}
      );
    } else {
      Editing.imageOverlay = MapModule.createImageOverlay(
        map, AppState.image.dataUrl, AppState.image.width, AppState.image.height,
        corners, {opacity: 0.3}
      );
    }

    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var isSelected = (i === Editing.currentFeatureIndex);
      MapModule.addGeoJSON(map, {type: 'FeatureCollection', features: [features[i]]}, {
        fillColor: isSelected ? '#ff6b35' : '#1a73e8',
        fillOpacity: isSelected ? 0.3 : 0.15,
        strokeColor: isSelected ? '#ff6b35' : '#1a73e8',
        strokeWeight: isSelected ? 3 : 2
      });
    }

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
    var isSelected = (index === Editing.selectedVertexIndex);
    var circle = new T.Circle(new T.LngLat(lng, lat), isSelected ? 10 : 7, {
      color: isSelected ? '#ea4335' : '#1a73e8',
      fillColor: isSelected ? '#ff6b35' : '#ffffff',
      weight: isSelected ? 3 : 2,
      opacity: 1,
      fillOpacity: isSelected ? 0.8 : 1
    });
    map.addOverLay(circle);
    circle._vertexIndex = index;

    // 点击顶点 → 选中（或不选中），不触发拖拽
    circle.addEventListener('click', function(e) {
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      Editing.selectedVertexIndex = index;
      Editing.drawAllPolygons();
      var hint = document.getElementById('edit-hint');
      hint.textContent = '已选中顶点 #' + (index + 1) + ' | 按 Delete 键或点击地图空白处添加顶点来删除';
      hint.style.color = '#ea4335';
    });

    // 拖拽支持
    Editing.enableDrag(circle);

    return circle;
  },

  enableDrag: function(circle) {
    var map = AppState.mapInstance;
    var container = map.getContainer();
    var isDragging = false;
    var dragIndex = circle._vertexIndex;
    var currentCircle = circle;

    circle.addEventListener('mousedown', function(e) {
      isDragging = true;
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    });

    container.addEventListener('mousemove', function(e) {
      if (!isDragging) return;
      var rect = container.getBoundingClientRect();
      var lngLat = map.containerPointToLngLat(
        new T.Point(e.clientX - rect.left, e.clientY - rect.top)
      );

      var snapped = Editing.snapToEdge(lngLat.getLng(), lngLat.getLat());
      if (snapped) {
        lngLat = new T.LngLat(snapped.lng, snapped.lat);
      }

      // 更新数据
      var coords = AppState.features.features[Editing.currentFeatureIndex].geometry.coordinates[0];
      coords[dragIndex] = [lngLat.getLng(), lngLat.getLat()];
      if (dragIndex === 0) {
        coords[coords.length - 1] = [lngLat.getLng(), lngLat.getLat()];
      }

      // 替换圆（天地图 T.Circle 无 setLngLat/setCenter）
      map.removeOverLay(currentCircle);
      currentCircle = new T.Circle(lngLat, 7, {
        color: '#1a73e8',
        fillColor: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 1
      });
      map.addOverLay(currentCircle);
      currentCircle._vertexIndex = dragIndex;
      Editing.vertexMarkers[dragIndex] = currentCircle;
    });

    var onMouseUp = function() {
      if (isDragging) {
        isDragging = false;
        Editing.drawAllPolygons();
      }
    };
    container.addEventListener('mouseup', onMouseUp);
    container.addEventListener('mouseleave', onMouseUp);
  },

  // ========== 吸附 ==========

  snapToEdge: function(lng, lat) {
    var imgPt = Affine.geoToImage(lng, lat, AppState.transformMatrix);
    if (!imgPt) return null;

    if (!AppState._edgeMap) return null;

    var threshold = Editing.snapThreshold;
    var x = Math.round(imgPt.imageX), y = Math.round(imgPt.imageY);
    var edgeData = AppState._edgeMap;
    var bestX = x, bestY = y, bestDist = threshold * threshold;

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

  // ========== 多边形选择 & 顶点操作 ==========

  bindMapClick: function() {
    var map = AppState.mapInstance;

    map.addEventListener('click', function(e) {
      var clickLng = e.lnglat.getLng();
      var clickLat = e.lnglat.getLat();

      // 如果已选中顶点，点击其他位置→取消选中
      if (Editing.selectedVertexIndex >= 0) {
        Editing.selectedVertexIndex = -1;
        Editing.drawAllPolygons();
        document.getElementById('edit-hint').textContent =
          '点击顶点选中 | 拖拽移动 | 点击多边形空白处添加顶点到最近边';
        document.getElementById('edit-hint').style.color = '';
        return;
      }

      // 检查是否点击了当前多边形的空白区域 → 添加顶点到最近边
      var feature = AppState.features.features[Editing.currentFeatureIndex];
      if (feature) {
        var coords = feature.geometry.coordinates[0];
        if (Editing.pointInPolygon(clickLng, clickLat, coords)) {
          // 添加到最近边的中点
          Editing.addVertexAt(clickLng, clickLat, coords);
          return;
        }
      }

      // 检查是否点击了其他多边形 → 切换选中
      for (var i = 0; i < AppState.features.features.length; i++) {
        if (i === Editing.currentFeatureIndex) continue;
        var coords = AppState.features.features[i].geometry.coordinates[0];
        if (Editing.pointInPolygon(clickLng, clickLat, coords)) {
          Editing.selectFeature(i);
          return;
        }
      }
    });

    // 键盘快捷键：Delete 删除选中顶点
    document.addEventListener('keydown', function(e) {
      if (AppState.currentStep !== 5) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && Editing.selectedVertexIndex >= 0) {
        e.preventDefault();
        Editing.deleteSelectedVertex();
      }
    });
  },

  /**
   * 在点击位置最近的边上添加顶点
   */
  addVertexAt: function(lng, lat, coords) {
    var bestIdx = 0, bestDist = Infinity;
    for (var i = 0; i < coords.length - 1; i++) {
      var d = Editing.pointToSegmentDist(lng, lat,
        coords[i][0], coords[i][1],
        coords[i + 1][0], coords[i + 1][1]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    coords.splice(bestIdx + 1, 0, [lng, lat]);
    Editing.drawAllPolygons();
    document.getElementById('edit-hint').textContent =
      '已添加顶点 | 拖拽移动，接近边界线时自动吸附';
  },

  pointToSegmentDist: function(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
    var t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    var projX = x1 + t * dx, projY = y1 + t * dy;
    return Math.sqrt((px - projX) * (px - projX) + (py - projY) * (py - projY));
  },

  deleteSelectedVertex: function() {
    var feature = AppState.features.features[Editing.currentFeatureIndex];
    if (!feature) return;
    var coords = feature.geometry.coordinates[0];

    // 至少保留 3 个顶点（不含闭合点）
    if (coords.length - 1 <= 3) {
      alert('至少需要 3 个顶点');
      return;
    }

    var idx = Editing.selectedVertexIndex;
    coords.splice(idx, 1);

    // 如果删除的是首点，更新闭合点
    if (idx === 0) {
      coords[coords.length - 1] = [coords[0][0], coords[0][1]];
    }

    Editing.selectedVertexIndex = -1;
    Editing.drawAllPolygons();
    document.getElementById('edit-hint').textContent =
      '顶点已删除 | 点击顶点选中，拖拽移动';
    document.getElementById('edit-hint').style.color = '';
  },

  selectFeature: function(index) {
    Editing.currentFeatureIndex = index;
    Editing.selectedVertexIndex = -1;
    Editing.drawAllPolygons();
    var name = AppState.features.features[index].properties.name;
    document.getElementById('edit-hint').textContent =
      '编辑: ' + name + ' | 点击顶点选中 | 拖拽移动 | 点击多边形内添加顶点';
    document.getElementById('edit-hint').style.color = '';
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

  deleteCurrentPolygon: function() {
    if (AppState.features.features.length <= 1) {
      alert('至少保留一个多边形');
      return;
    }
    AppState.features.features.splice(Editing.currentFeatureIndex, 1);
    Editing.currentFeatureIndex = Math.min(Editing.currentFeatureIndex, AppState.features.features.length - 1);
    Editing.selectedVertexIndex = -1;
    Editing.drawAllPolygons();
  }
};
