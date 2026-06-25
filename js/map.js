// js/map.js
"use strict";

var MapModule = {

  /**
   * 在指定容器中创建天地图实例
   */
  createMap: function(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return null;

    // 确保容器有尺寸
    if (container.clientHeight === 0) {
      container.style.height = '400px';
    }

    var map = new T.Map(containerId);
    map.centerAndZoom(new T.LngLat(104.066, 30.573), 13); // 默认成都中心
    map.enableScrollWheelZoom();

    return map;
  },

  /**
   * 在地图上添加标注点
   */
  addMarker: function(map, lng, lat, label) {
    var marker = new T.Marker(new T.LngLat(lng, lat));
    map.addOverLay(marker);

    if (label) {
      var labelOverlay = new T.Label({
        text: label,
        position: new T.LngLat(lng, lat),
        offset: new T.Point(10, -10)
      });
      map.addOverLay(labelOverlay);
      marker._label = labelOverlay;
    }

    return marker;
  },

  /**
   * 移除地图上的标注
   */
  removeMarker: function(map, marker) {
    if (marker._label) map.removeOverLay(marker._label);
    map.removeOverLay(marker);
  },

  /**
   * 清理地图上所有叠加物
   */
  clearOverlays: function(map) {
    map.clearOverLays();
  },

  /**
   * 在地图上叠加 GeoJSON 多边形
   */
  addGeoJSON: function(map, featureCollection, style) {
    style = style || {
      fillColor: '#1a73e8',
      fillOpacity: 0.2,
      strokeColor: '#1a73e8',
      strokeWeight: 2
    };

    var overlays = [];
    var features = featureCollection.features || [];

    for (var i = 0; i < features.length; i++) {
      var geom = features[i].geometry;
      if (!geom || geom.type !== 'Polygon') continue;

      var coords = geom.coordinates[0];
      var points = [];
      for (var j = 0; j < coords.length; j++) {
        points.push(new T.LngLat(coords[j][0], coords[j][1]));
      }

      var polygon = new T.Polygon(points, {
        color: style.strokeColor,
        weight: style.strokeWeight,
        opacity: 0.8,
        fillColor: style.fillColor,
        fillOpacity: style.fillOpacity
      });
      map.addOverLay(polygon);
      overlays.push(polygon);
    }

    return overlays;
  },

  /**
   * 在地图上添加可拖拽的控制点
   */
  addDraggablePoint: function(map, lng, lat, onDrag) {
    var pt = new T.LngLat(lng, lat);

    var circle = new T.Circle(pt, 6, {
      color: '#1a73e8',
      fillColor: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 1
    });
    map.addOverLay(circle);

    circle._draggable = true;
    circle._onDrag = onDrag;

    return circle;
  },

  /**
   * 获取当前地图视图的经纬度范围
   */
  getBounds: function(map) {
    var bounds = map.getBounds();
    return {
      sw: bounds.getSouthWest(),
      ne: bounds.getNorthEast()
    };
  },

  /**
   * 设置地图视图到指定范围
   */
  fitBounds: function(map, points) {
    if (!points || points.length === 0) return;

    var minLng = points[0].lng, maxLng = points[0].lng;
    var minLat = points[0].lat, maxLat = points[0].lat;

    for (var i = 1; i < points.length; i++) {
      if (points[i].lng < minLng) minLng = points[i].lng;
      if (points[i].lng > maxLng) maxLng = points[i].lng;
      if (points[i].lat < minLat) minLat = points[i].lat;
      if (points[i].lat > maxLat) maxLat = points[i].lat;
    }

    var sw = new T.LngLat(minLng, minLat);
    var ne = new T.LngLat(maxLng, maxLat);
    map.setViewport([sw, ne]);
  }
};
