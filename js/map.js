// js/map.js
"use strict";

var MapModule = {

  // 存储每个地图容器的相关引用
  _maps: {},
  _drawnItems: {},   // FeatureGroup for each map
  _editHandler: {},

  /**
   * 在指定容器中创建 Leaflet 地图，加载天地图瓦片
   */
  createMap: function(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return null;

    if (container.clientHeight === 0) {
      container.style.height = '400px';
    }

    // 清理旧实例
    if (MapModule._maps[containerId]) {
      MapModule._maps[containerId].remove();
    }

    var map = L.map(containerId, {
      center: [32.078, 120.53],  // 默认
      zoom: 13,
    });

    // 天地图瓦片
    L.tileLayer.chinaProvider('TianDiTu.Normal.Map', {
      maxZoom: 18, minZoom: 1,
    }).addTo(map);
    L.tileLayer.chinaProvider('TianDiTu.Normal.Annotion', {
      maxZoom: 18, minZoom: 1,
    }).addTo(map);

    // 编辑用的 FeatureGroup
    var drawnItems = L.featureGroup().addTo(map);
    MapModule._drawnItems[containerId] = drawnItems;

    MapModule._maps[containerId] = map;
    return map;
  },

  /**
   * 销毁地图实例
   */
  destroyMap: function(containerId) {
    if (MapModule._maps[containerId]) {
      MapModule._maps[containerId].remove();
      delete MapModule._maps[containerId];
      delete MapModule._drawnItems[containerId];
    }
  },

  /**
   * 获取 FeatureGroup（用于存储编辑图层）
   */
  getDrawnItems: function(map) {
    var id = map.getContainer().id;
    return MapModule._drawnItems[id];
  },

  // ========== 标注 ==========

  addMarker: function(map, lng, lat, label) {
    var marker = L.circleMarker([lat, lng], {
      radius: 6, color: '#1a73e8', fillColor: '#fff',
      weight: 2, fillOpacity: 1,
    }).addTo(map);
    if (label) marker.bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -8] });
    return marker;
  },

  removeMarker: function(map, marker) {
    map.removeLayer(marker);
  },

  // ========== 清理 ==========

  clearOverlays: function(map) {
    var drawnItems = MapModule.getDrawnItems(map);
    if (drawnItems) drawnItems.clearLayers();
    // 也清理直接添加在 map 上的非 FeatureGroup 图层
    map.eachLayer(function(layer) {
      if (layer instanceof L.CircleMarker || layer instanceof L.Polygon ||
          layer instanceof L.Polyline || layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });
  },

  // ========== GeoJSON / 多边形显示 ==========

  /**
   * 添加 GeoJSON FeatureCollection 到地图
   * 注意：GeoJSON 坐标是 [lng, lat]，Leaflet 自动处理转换
   */
  addGeoJSON: function(map, featureCollection, style) {
    style = style || {
      fillColor: '#1a73e8', fillOpacity: 0.2,
      color: '#1a73e8', weight: 2,
    };
    var overlays = [];
    L.geoJSON(featureCollection, {
      style: style,
      onEachFeature: function(feature, layer) {
        overlays.push(layer);
      }
    }).addTo(map);
    return overlays;
  },

  /**
   * 将 GeoJSON FeatureCollection 添加到可编辑的 FeatureGroup 中
   * 用于步骤⑤微调修正
   */
  addEditableGeoJSON: function(map, featureCollection, style) {
    var drawnItems = MapModule.getDrawnItems(map);
    if (!drawnItems) return [];
    drawnItems.clearLayers();

    style = style || {
      fillColor: '#1a73e8', fillOpacity: 0.15,
      color: '#1a73e8', weight: 2,
    };

    var layers = [];
    L.geoJSON(featureCollection, {
      style: style,
      onEachFeature: function(feature, layer) {
        drawnItems.addLayer(layer);
        layers.push(layer);
        // 启用编辑
        if (layer.editing) layer.editing.enable();
      }
    });

    return layers;
  },

  /**
   * 从可编辑 FeatureGroup 导出 GeoJSON
   */
  getEditedGeoJSON: function(map) {
    var drawnItems = MapModule.getDrawnItems(map);
    if (!drawnItems) return { type: 'FeatureCollection', features: [] };
    return drawnItems.toGeoJSON();
  },

  /**
   * 同步编辑后的数据回 AppState.features
   */
  syncEditedFeatures: function(map) {
    var geo = MapModule.getEditedGeoJSON(map);
    // 保留原有 properties
    var oldFeatures = AppState.features.features;
    var newFeatures = geo.features;
    for (var i = 0; i < newFeatures.length; i++) {
      newFeatures[i].properties = (oldFeatures[i] && oldFeatures[i].properties)
        ? oldFeatures[i].properties
        : { id: 'edited_' + i, name: '边界 ' + (i + 1), area: 0, perimeter: 0 };
    }
    AppState.features = geo;
  },

  // ========== 图片叠层 ==========

  /**
   * Leaflet 原生 ImageOverlay，无需 CSS hack
   */
  createImageOverlay: function(map, imageUrl, w, h, corners, options) {
    options = options || {};
    // Leaflet ImageOverlay bounds 用 [[lat,lng],[lat,lng]] 格式
    var bounds = [[corners[3].lat, corners[3].lng], [corners[1].lat, corners[1].lng]];

    var overlay = L.imageOverlay(imageUrl, bounds, {
      opacity: options.opacity !== undefined ? options.opacity : 0.5,
      interactive: false,
    }).addTo(map);

    return {
      setOpacity: function(val) { overlay.setOpacity(val); },
      remove: function() { map.removeLayer(overlay); },
    };
  },

  // ========== 视图 ==========

  fitBounds: function(map, points) {
    if (!points || points.length === 0) return;
    var bounds = [];
    for (var i = 0; i < points.length; i++) {
      bounds.push([points[i].lat, points[i].lng]);
    }
    map.fitBounds(bounds, { padding: [20, 20] });
  },

  // ========== 拖拽点 ==========

  addDraggablePoint: function(map, lng, lat, onDrag) {
    var marker = L.circleMarker([lat, lng], {
      radius: 6, color: '#1a73e8', fillColor: '#fff',
      weight: 2, fillOpacity: 1, draggable: true,
    }).addTo(map);

    marker.on('drag', function(e) {
      var ll = e.target.getLatLng();
      if (onDrag) onDrag(ll.lng, ll.lat);
    });

    return marker;
  },
};
