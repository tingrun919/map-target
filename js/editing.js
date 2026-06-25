// js/editing.js
"use strict";

var Editing = {
  currentFeatureIndex: 0,
  imageOverlay: null,
  editLayers: [],         // 当前可编辑的图层
  _syncing: false,        // 防递归同步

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

    // 合并过近的顶点
    if (AppState.features.features.length > 0) {
      var merged = 0;
      for (var fi = 0; fi < AppState.features.features.length; fi++) {
        merged += Editing.mergeCloseVertices(AppState.features.features[fi], 10);
      }
      if (merged > 0) console.log('已自动合并 ' + merged + ' 个过近顶点');
    }

    // 用 leaflet.draw 的可编辑 FeatureGroup 显示多边形
    Editing.setupEditLayers();

    // 透明度
    var opacitySlider = document.getElementById('edit-opacity-slider');
    if (opacitySlider) {
      opacitySlider.value = 30;
      opacitySlider.oninput = function() {
        if (Editing.imageOverlay) {
          Editing.imageOverlay.setOpacity(parseInt(this.value) / 100);
        }
      };
    }

    // 删除按钮
    document.getElementById('delete-polygon-btn').onclick = Editing.deleteCurrentPolygon;

    document.getElementById('next-btn').disabled = false;
    document.getElementById('edit-hint').textContent =
      '点击左侧 ✏️ 编辑按钮进入编辑模式 | 拖拽顶点 | 点击边中点添加 | 点击顶点按Delete删除';
  },

  // ========== 顶点合并 ==========

  mergeCloseVertices: function(feature, minDistMeters) {
    var coords = feature.geometry.coordinates[0];
    var merged = 0;
    for (var round = 0; round < 5; round++) {
      var changed = false;
      for (var i = 0; i < coords.length - 1; i++) {
        var d = Editing.haversineDistance(
          coords[i][0], coords[i][1], coords[i+1][0], coords[i+1][1]);
        if (d < minDistMeters) {
          var midLng = (coords[i][0] + coords[i+1][0]) / 2;
          var midLat = (coords[i][1] + coords[i+1][1]) / 2;
          coords.splice(i, 2, [midLng, midLat]);
          if (i === 0) coords[coords.length - 1] = [midLng, midLat];
          merged++; changed = true;
          break;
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
    var a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) *
            Math.sin(dLng/2) * Math.sin(dLng/2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },

  // ========== 可编辑图层 (leaflet.draw) ==========

  setupEditLayers: function() {
    var map = AppState.mapInstance;
    Editing.editLayers = [];

    var drawnItems = MapModule.getDrawnItems(map);
    drawnItems.clearLayers();

    // 创建 draw control（仅编辑，不绘制）
    if (!Editing._drawControl) {
      Editing._drawControl = new L.Control.Draw({
        draw: false,
        edit: { featureGroup: drawnItems },
      });
      map.addControl(Editing._drawControl);
    }

    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var geom = features[i].geometry;
      if (!geom || geom.type !== 'Polygon') continue;

      var coords = geom.coordinates[0];
      // 去掉 GeoJSON 的闭合重复点（Leaflet 会自动闭合）
      if (coords.length > 1 &&
          coords[0][0] === coords[coords.length-1][0] &&
          coords[0][1] === coords[coords.length-1][1]) {
        coords = coords.slice(0, -1);
      }
      var latlngs = [];
      for (var j = 0; j < coords.length; j++) {
        latlngs.push([coords[j][1], coords[j][0]]);
      }

      var polygon = L.polygon(latlngs, {
        color: '#1a73e8', weight: 2, fillColor: '#1a73e8', fillOpacity: 0.25,
      });
      drawnItems.addLayer(polygon);
      polygon._featureIndex = i;
      Editing.editLayers.push(polygon);
    }

    // 编辑/删除事件 → 同步回 AppState
    map.on(L.Draw.Event.EDITED, function() {
      Editing.syncFromLayers();
    });
    map.on(L.Draw.Event.DELETED, function() {
      Editing.syncFromLayers();
    });
  },

  syncFromLayers: function() {
    Editing._syncing = true;
    AppState.features.features = [];
    for (var i = 0; i < Editing.editLayers.length; i++) {
      var layer = Editing.editLayers[i];
      var latlngs = layer.getLatLngs()[0];

      // Leaflet [lat, lng] → GeoJSON [lng, lat]
      var coords = [];
      for (var j = 0; j < latlngs.length; j++) {
        coords.push([latlngs[j].lng, latlngs[j].lat]);
      }
      // 确保闭合（GeoJSON RFC 7946 要求首尾坐标相同）
      if (coords.length > 0 &&
          (coords[0][0] !== coords[coords.length-1][0] ||
           coords[0][1] !== coords[coords.length-1][1])) {
        coords.push([coords[0][0], coords[0][1]]);
      }

      AppState.features.features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [coords] },
        properties: {
          id: 'edited_' + i,
          name: '边界 ' + (i + 1),
          area: 0, perimeter: 0,
        }
      });
    }
    Editing._syncing = false;
  },

  // ========== 删除多边形 ==========

  deleteCurrentPolygon: function() {
    var drawnItems = MapModule.getDrawnItems(AppState.mapInstance);
    if (!drawnItems) return;
    var layers = drawnItems.getLayers();
    if (layers.length <= 1) { alert('至少保留一个多边形'); return; }
    // 删除最后一个（leaflet.draw 工具栏的删除按钮更好用）
    drawnItems.removeLayer(layers[layers.length - 1]);
    Editing.editLayers.pop();
    Editing.syncFromLayers();
    Editing.setupEditLayers();
  },
};
