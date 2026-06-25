// js/extraction.js
"use strict";

var Extraction = {
  overlays: [],

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 叠图片到地图
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    MapModule.fitBounds(map, corners);

    // 叠加图片
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));
    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {opacity: 0.3});
    map.addOverLay(imgOverlay);

    // 绑定提取按钮
    document.getElementById('extract-btn').addEventListener('click', Extraction.runExtraction);

    // 绑定阈值滑块
    document.getElementById('canny-slider').addEventListener('input', function() {
      document.getElementById('extract-status').textContent =
        'Canny 阈值: ' + this.value + '（调整后点击"提取边界"重试）';
    });

    document.getElementById('extract-btn').disabled = false;
  },

  runExtraction: function() {
    var status = document.getElementById('extract-status');
    status.textContent = '处理中...';

    setTimeout(function() {
      try {
        var img = new Image();
        img.onerror = function() { console.error('图片加载失败'); };
        img.onload = function() {
          Extraction.processImage(img);
        };
        img.src = AppState.image.dataUrl;
      } catch (e) {
        status.textContent = 'OpenCV 处理失败: ' + e.message;
      }
    }, 50);
  },

  processImage: function(img) {
    var status = document.getElementById('extract-status');
    var cannyThreshold = parseInt(document.getElementById('canny-slider').value);

    // 创建 canvas 获取 ImageData
    var canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

    // OpenCV.js 处理管线
    var src, gray, blurred, edges, closed, kernel, contours, hierarchy;
    try {
      src = cv.matFromImageData(imageData);

      // 1. 灰度化
      gray = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

      // 2. 高斯模糊降噪
      blurred = new cv.Mat();
      cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

      // 3. Canny 边缘检测
      edges = new cv.Mat();
      cv.Canny(blurred, edges, cannyThreshold, cannyThreshold * 2);

      // 4. 形态学闭运算（连接断边）
      kernel = cv.Mat.ones(3, 3, cv.CV_8U);
      closed = new cv.Mat();
      cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernel);

      // 5. 查找轮廓
      contours = new cv.MatVector();
      hierarchy = new cv.Mat();
      cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

      // 6. 转换为 GeoJSON 多边形
      AppState.features.features = [];
      var minArea = (img.width * img.height) * 0.001;

      for (var i = 0; i < contours.size(); i++) {
        var contour = contours.get(i);
        var area = cv.contourArea(contour);

        if (area < minArea) continue;

        // Douglas-Peucker 多边形近似
        var epsilon = 0.005 * cv.arcLength(contour, true);
        var approx = new cv.Mat();
        cv.approxPolyDP(contour, approx, epsilon, true);

        // 提取顶点坐标 -> 地理坐标
        var coords = [];
        for (var j = 0; j < approx.rows; j++) {
          var px = approx.data32S[j * 2];
          var py = approx.data32S[j * 2 + 1];
          var geo = Affine.imageToGeo(px, py, AppState.transformMatrix);
          if (geo) coords.push([geo.lng, geo.lat]);
        }

        if (coords.length >= 3) {
          // 闭合多边形
          if (coords[0][0] !== coords[coords.length - 1][0] ||
              coords[0][1] !== coords[coords.length - 1][1]) {
            coords.push([coords[0][0], coords[0][1]]);
          }

          AppState.features.features.push({
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [coords] },
            properties: {
              id: 'polygon_' + i,
              name: '边界 ' + (AppState.features.features.length + 1),
              area: 0,
              perimeter: 0
            }
          });
        }

        approx.delete();
      }
    } finally {
      if (src) src.delete();
      if (gray) gray.delete();
      if (blurred) blurred.delete();
      if (edges) edges.delete();
      if (closed) closed.delete();
      if (kernel) kernel.delete();
      if (contours) contours.delete();
      if (hierarchy) hierarchy.delete();
    }

    // 显示结果
    Extraction.showResults();

    var count = AppState.features.features.length;
    if (count === 0) {
      status.textContent = '未提取到边界，请降低阈值后重试';
    } else {
      status.textContent = '已提取 ' + count + ' 个边界多边形';
      document.getElementById('next-btn').disabled = false;
    }
  },

  showResults: function() {
    var map = AppState.mapInstance;
    for (var i = 0; i < Extraction.overlays.length; i++) {
      map.removeOverLay(Extraction.overlays[i]);
    }
    Extraction.overlays = [];

    Extraction.overlays = MapModule.addGeoJSON(map, AppState.features, {
      fillColor: '#1a73e8',
      fillOpacity: 0.2,
      strokeColor: '#1a73e8',
      strokeWeight: 2
    });
  }
};
