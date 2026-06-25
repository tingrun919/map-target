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
   map.centerAndZoom(new T.LngLat(120.5299758911, 32.0781383534), 13);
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
    // 移除自定义图片叠加（CSS transform 方式）
    if (MapModule._imageOverlays) {
      var id = map.getContainer().id;
      if (MapModule._imageOverlays[id]) {
        MapModule._imageOverlays[id].remove();
      }
    }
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
  },

  /**
   * 在天地图 v4 上叠加图片（CSS transform 实现，替代不存在的 T.ImageOverlay）
   * @param {Object} map - 天地图实例
   * @param {string} imageUrl - 图片 data URL
   * @param {number} w - 图片宽度(px)
   * @param {number} h - 图片高度(px)
   * @param {Array} corners - 4 个角点 [{lng, lat}, ...] 顺序: 左上, 右上, 右下, 左下
   * @param {Object} [options] - 选项
   * @param {number} [options.opacity=0.5] - 透明度
   * @returns {Object} { setOpacity, remove }
   */
  createImageOverlay: function(map, imageUrl, w, h, corners, options) {
    options = options || {};
    var opacity = options.opacity !== undefined ? options.opacity : 0.5;

    MapModule._imageOverlays = MapModule._imageOverlays || {};
    var containerId = map.getContainer().id;
    if (MapModule._imageOverlays[containerId]) {
      MapModule._imageOverlays[containerId].remove();
    }

    var div = document.createElement('div');
    div.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:100;transform-origin:0 0;';

    var img = document.createElement('img');
    img.src = imageUrl;
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    img.style.opacity = opacity;
    div.appendChild(img);

    var container = map.getContainer();
    container.appendChild(div);

    function update() {
      if (!map.lngLatToContainerPoint) return;
      var tl = map.lngLatToContainerPoint(new T.LngLat(corners[0].lng, corners[0].lat));
      var tr = map.lngLatToContainerPoint(new T.LngLat(corners[1].lng, corners[1].lat));
      var bl = map.lngLatToContainerPoint(new T.LngLat(corners[3].lng, corners[3].lat));

      var a = (tr.x - tl.x) / w;
      var b = (tr.y - tl.y) / w;
      var c = (bl.x - tl.x) / h;
      var d = (bl.y - tl.y) / h;

      div.style.transform = 'matrix(' + a + ',' + b + ',' + c + ',' + d + ',' + tl.x + ',' + tl.y + ')';
    }

    map.on('moveend', update);
    map.on('zoomend', update);
    map.on('dragend', update);
    update();

    var overlay = {
      setOpacity: function(val) {
        img.style.opacity = val;
      },
      remove: function() {
        map.off('moveend', update);
        map.off('zoomend', update);
        map.off('dragend', update);
        if (div.parentNode) {
          container.removeChild(div);
        }
        delete MapModule._imageOverlays[containerId];
      }
    };

    MapModule._imageOverlays[containerId] = overlay;
    return overlay;
  }
};
