// js/extraction.js
"use strict";

var Extraction = {
  overlays: [],
  imageOverlay: null,     // 图片叠层引用（用于透明度调整）
  mode: 'auto',           // 'auto' | 'manual'
  drawPoints: [],         // 手动绘制中的顶点 [lng, lat]
  drawMarkers: [],        // 手动绘制中的地图标记
  drawPolyline: null,     // 手动绘制中的半透明预览线
  isDrawing: false,
  _eventsBound: false,    // 防止重复绑定事件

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

    Extraction.imageOverlay = MapModule.createImageOverlay(
      map, AppState.image.dataUrl, AppState.image.width, AppState.image.height,
      corners, {opacity: 0.3}
    );

    // 重置状态
    Extraction.mode = 'auto';
    Extraction.drawPoints = [];
    Extraction.drawMarkers = [];
    Extraction.drawPolyline = null;
    Extraction.isDrawing = false;

    Extraction.bindEvents();
    Extraction.switchMode('auto');

    // 透明度滑块
    var opacitySlider = document.getElementById('extract-opacity-slider');
    if (opacitySlider) {
      opacitySlider.value = 30;
      opacitySlider.addEventListener('input', function() {
        if (Extraction.imageOverlay) {
          Extraction.imageOverlay.setOpacity(parseInt(this.value) / 100);
        }
      });
    }

    document.getElementById('extract-status').textContent = '选择模式：自动提取 或 手动绘制';
    document.getElementById('next-btn').disabled = (AppState.features.features.length === 0);
  },

  bindEvents: function() {
    if (Extraction._eventsBound) return; // 只绑定一次，避免重复监听
    Extraction._eventsBound = true;

    // 模式切换
    document.getElementById('mode-auto').addEventListener('click', function() {
      Extraction.switchMode('auto');
    });
    document.getElementById('mode-manual').addEventListener('click', function() {
      Extraction.switchMode('manual');
    });

    // 自动提取按钮
    document.getElementById('extract-btn').addEventListener('click', Extraction.runExtraction);

    // 敏感度滑块
    document.getElementById('canny-slider').addEventListener('input', function() {
      document.getElementById('extract-status').textContent =
        '敏感度: ' + this.value + '（越低越敏感，调整后点击"提取边界"重试）';
    });

    // 手动绘制按钮
    document.getElementById('draw-start-btn').addEventListener('click', Extraction.startDrawing);
    document.getElementById('draw-finish-btn').addEventListener('click', Extraction.finishDrawing);
    document.getElementById('draw-cancel-btn').addEventListener('click', Extraction.cancelDrawing);
  },

  // ============ 模式切换 ============

  switchMode: function(mode) {
    Extraction.mode = mode;

    document.getElementById('mode-auto').classList.toggle('active', mode === 'auto');
    document.getElementById('mode-manual').classList.toggle('active', mode === 'manual');
    document.getElementById('auto-controls').classList.toggle('hidden', mode !== 'auto');
    document.getElementById('manual-controls').classList.toggle('hidden', mode !== 'manual');

    if (mode === 'auto') {
      Extraction.cancelDrawing();
      document.getElementById('extract-status').textContent = '点击「提取边界」从图片中提取多边形';
    } else {
      document.getElementById('extract-status').textContent = '点击「开始绘制」在地图上描画边界';
    }
  },

  // ============ 自动提取（改进版） ============

  runExtraction: function() {
    var status = document.getElementById('extract-status');

    // 检查 OpenCV 是否就绪
    if (typeof cv === 'undefined') {
      status.textContent = 'OpenCV.js 未加载，请刷新页面重试';
      return;
    }
    if (typeof cv.matFromImageData === 'undefined') {
      status.textContent = 'OpenCV.js 正在初始化，请稍后再试...';
      return;
    }

    status.textContent = '处理中...';

    setTimeout(function() {
      try {
        var img = new Image();
        img.onerror = function() { status.textContent = '图片加载失败'; };
        img.onload = function() { Extraction.processImage(img); };
        img.src = AppState.image.dataUrl;
      } catch (e) {
        status.textContent = '处理失败: ' + (e.message || '未知错误');
      }
    }, 50);
  },

  processImage: function(img) {
    var status = document.getElementById('extract-status');
    var threshold = parseInt(document.getElementById('canny-slider').value);
    var targetColor = document.getElementById('target-color').value;

    var canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

    var src, gray, binary, kernel, dilated, contours, hierarchy;
    var blurred, edges; // 仅黑色管线使用
    try {
      src = cv.matFromImageData(imageData);

      // 根据目标颜色选择处理管线
      if (targetColor === 'red' || targetColor === 'blue') {
        // === 彩色细线管线：颜色强度 → 阈值二值化 → 膨胀 → 轮廓 ===
        gray = new cv.Mat();

        if (targetColor === 'red') {
          Extraction._computeRedness(src, gray);
        } else {
          Extraction._computeBlueness(src, gray);
        }

        // 直接阈值二值化（Canny 会把细线模糊掉，改用阈值）
        binary = new cv.Mat();
        cv.threshold(gray, binary, threshold, 255, cv.THRESH_BINARY);

        // 膨胀连接断开的细线
        kernel = cv.Mat.ones(2, 2, cv.CV_8U);
        dilated = new cv.Mat();
        cv.dilate(binary, dilated, kernel, new cv.Point(-1, -1), 1);

        // 查找轮廓
        contours = new cv.MatVector();
        hierarchy = new cv.Mat();
        cv.findContours(dilated, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

      } else {
        // === 黑色线条管线：灰度 → 高斯模糊 → Canny → 闭运算 → 轮廓 ===
        gray = new cv.Mat();
        cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

        blurred = new cv.Mat();
        cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

        edges = new cv.Mat();
        cv.Canny(blurred, edges, threshold, threshold * 2);

        kernel = cv.Mat.ones(3, 3, cv.CV_8U);
        dilated = new cv.Mat();
        cv.morphologyEx(edges, dilated, cv.MORPH_CLOSE, kernel);

        contours = new cv.MatVector();
        hierarchy = new cv.Mat();
        cv.findContours(dilated, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      }

      // 转换为 GeoJSON 多边形
      AppState.features.features = [];
      var minArea = (img.width * img.height) * 0.0005;
      var borderMargin = 5;

      for (var i = 0; i < contours.size(); i++) {
        var contour = contours.get(i);
        var area = cv.contourArea(contour);

        if (area < minArea) continue;

        if (Extraction._touchesBorder(contour, img.width, img.height, borderMargin)) continue;

        var epsilon = 0.005 * cv.arcLength(contour, true);
        var approx = new cv.Mat();
        cv.approxPolyDP(contour, approx, epsilon, true);

        var coords = [];
        for (var j = 0; j < approx.rows; j++) {
          var px = approx.data32S[j * 2];
          var py = approx.data32S[j * 2 + 1];
          var geo = Affine.imageToGeo(px, py, AppState.transformMatrix);
          if (geo) coords.push([geo.lng, geo.lat]);
        }

        if (coords.length >= 3) {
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
      if (binary) binary.delete();
      if (blurred) blurred.delete();
      if (edges) edges.delete();
      if (kernel) kernel.delete();
      if (dilated) dilated.delete();
      if (contours) contours.delete();
      if (hierarchy) hierarchy.delete();
    }

    Extraction.showResults();

    var count = AppState.features.features.length;
    if (count === 0) {
      status.textContent = '未提取到边界，请尝试调低敏感度';
    } else {
      status.textContent = '已提取 ' + count + ' 个边界多边形';
      document.getElementById('next-btn').disabled = false;
    }
  },

  /**
   * 计算红色强度灰度图: 2*R - G - B, clamp 0-255
   * 全部使用 Mat+Mat 运算，避免 OpenCV.js 不支持标量
   */
  _computeRedness: function(src, dst) {
    var channels = new cv.MatVector();
    cv.split(src, channels);
    var r = channels.get(0);
    var g = channels.get(1);
    var b = channels.get(2);

    // 转 CV_16SC1 防溢出 (R+R 可能 >255)
    var r16 = new cv.Mat(); r.convertTo(r16, cv.CV_16SC1);
    var g16 = new cv.Mat(); g.convertTo(g16, cv.CV_16SC1);
    var b16 = new cv.Mat(); b.convertTo(b16, cv.CV_16SC1);

    // redness16 = R + R - G - B = 2R - G - B
    cv.add(r16, r16, r16);   // r16 = 2R
    cv.subtract(r16, g16, r16); // r16 = 2R - G
    cv.subtract(r16, b16, r16); // r16 = 2R - G - B

    // clamp: threshold(TRUNC) 裁剪 >255, threshold(TOZERO) 裁剪 <0
    var max255_16 = new cv.Mat(src.rows, src.cols, cv.CV_16SC1, [255]);
    cv.min(r16, max255_16, r16);          // cap at 255
    var zero16 = new cv.Mat(src.rows, src.cols, cv.CV_16SC1, [0]);
    cv.max(r16, zero16, r16);             // floor at 0

    r16.convertTo(dst, cv.CV_8UC1);       // 回 CV_8UC1

    for (var i = 0; i < channels.size(); i++) channels.get(i).delete();
    channels.delete();
    r16.delete(); g16.delete(); b16.delete();
    max255_16.delete(); zero16.delete();
  },

  /**
   * 计算蓝色强度灰度图: 2*B - R - G
   */
  _computeBlueness: function(src, dst) {
    var channels = new cv.MatVector();
    cv.split(src, channels);
    var r = channels.get(0);
    var g = channels.get(1);
    var b = channels.get(2);

    var r16 = new cv.Mat(); r.convertTo(r16, cv.CV_16SC1);
    var g16 = new cv.Mat(); g.convertTo(g16, cv.CV_16SC1);
    var b16 = new cv.Mat(); b.convertTo(b16, cv.CV_16SC1);

    cv.add(b16, b16, b16);   // 2B
    cv.subtract(b16, r16, b16); // 2B - R
    cv.subtract(b16, g16, b16); // 2B - R - G

    var max255_16 = new cv.Mat(src.rows, src.cols, cv.CV_16SC1, [255]);
    cv.min(b16, max255_16, b16);
    var zero16 = new cv.Mat(src.rows, src.cols, cv.CV_16SC1, [0]);
    cv.max(b16, zero16, b16);

    b16.convertTo(dst, cv.CV_8UC1);

    for (var i = 0; i < channels.size(); i++) channels.get(i).delete();
    channels.delete();
    r16.delete(); g16.delete(); b16.delete();
    max255_16.delete(); zero16.delete();
  },

  /**
   * 检查轮廓是否触碰图片边框
   */
  _touchesBorder: function(contour, imgW, imgH, margin) {
    for (var i = 0; i < contour.rows; i++) {
      var x = contour.data32S[i * 2];
      var y = contour.data32S[i * 2 + 1];
      if (x <= margin || x >= imgW - margin || y <= margin || y >= imgH - margin) {
        return true;
      }
    }
    return false;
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
  },

  // ============ 手动绘制 ============

  startDrawing: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    Extraction.isDrawing = true;
    Extraction.drawPoints = [];
    Extraction.clearDrawMarkers();

    // 更改地图光标
    var container = map.getContainer();
    container.classList.add('extract-crosshair');

    // 绑定地图点击事件
    map.addEventListener('click', Extraction.onMapClick);

    document.getElementById('draw-start-btn').disabled = true;
    document.getElementById('draw-finish-btn').disabled = true;
    document.getElementById('draw-cancel-btn').disabled = false;
    document.getElementById('extract-status').textContent = '请在地图上点击添加顶点，点「完成多边形」闭合';
  },

  onMapClick: function(e) {
    if (!Extraction.isDrawing) return;

    var lng = e.lnglat.getLng();
    var lat = e.lnglat.getLat();

    // 检查是否有吸附目标
    var snapped = Extraction.trySnap(lng, lat);
    if (snapped) {
      lng = snapped.lng;
      lat = snapped.lat;
    }

    Extraction.drawPoints.push([lng, lat]);

    // 绘制顶点标记
    var map = AppState.mapInstance;
    var marker = new T.Circle(new T.LngLat(lng, lat), 5, {
      color: '#ff6b35',
      fillColor: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 1
    });
    map.addOverLay(marker);
    Extraction.drawMarkers.push(marker);

    // 更新预览线（≥2个点时显示）
    Extraction.updateDrawPreview();

    // 更新按钮状态
    document.getElementById('draw-finish-btn').disabled = (Extraction.drawPoints.length < 3);
    document.getElementById('extract-status').textContent =
      '已添加 ' + Extraction.drawPoints.length + ' 个顶点' +
      (Extraction.drawPoints.length < 3 ? '（至少需要 3 个顶点）' : '，可以完成多边形');
  },

  trySnap: function(lng, lat) {
    // 复用编辑模块的边缘吸附逻辑：反算图片坐标，在 edgeMap 中找最近边缘点
    var imgPt = Affine.geoToImage(lng, lat, AppState.transformMatrix);
    if (!imgPt) return null;

    if (!AppState._edgeMap) {
      // 首次绘制时构建边缘图
      Extraction._buildEdgeMapSync();
    }
    if (!AppState._edgeMap) return null;

    var threshold = 15;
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

  /**
   * 构建边缘图（同步版本，适用于手动绘制模式）
   * 在首次调用 trySnap 时同步构建一次
   */
  _buildEdgeMapSync: function() {
    // 如果已有，不重复构建
    if (AppState._edgeMap) return;

    // 同步方式：用 Image 加载然后用 OpenCV 处理
    // 但需要在 init 时就提前构建，这里做个标记
    // 简化实现：直接读取已加载的图片 dataUrl，在 canvas 上绘制
    var img = new Image();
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

  updateDrawPreview: function() {
    var map = AppState.mapInstance;

    // 清除旧预览线
    if (Extraction.drawPolyline) {
      map.removeOverLay(Extraction.drawPolyline);
    }

    if (Extraction.drawPoints.length < 2) return;

    var points = [];
    for (var i = 0; i < Extraction.drawPoints.length; i++) {
      points.push(new T.LngLat(Extraction.drawPoints[i][0], Extraction.drawPoints[i][1]));
    }

    Extraction.drawPolyline = new T.Polyline(points, {
      color: '#ff6b35',
      weight: 2,
      opacity: 0.7,
      lineStyle: 'dashed'
    });
    map.addOverLay(Extraction.drawPolyline);
  },

  finishDrawing: function() {
    if (Extraction.drawPoints.length < 3) {
      alert('至少需要 3 个顶点才能构成多边形');
      return;
    }

    // 闭合多边形
    var coords = Extraction.drawPoints.slice();
    if (coords[0][0] !== coords[coords.length - 1][0] ||
        coords[0][1] !== coords[coords.length - 1][1]) {
      coords.push([coords[0][0], coords[0][1]]);
    }

    AppState.features.features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [coords] },
      properties: {
        id: 'manual_' + Date.now(),
        name: '手动绘制 ' + (AppState.features.features.length + 1),
        area: 0,
        perimeter: 0
      }
    });

    Extraction.stopDrawing();
    Extraction.showResults();

    var count = AppState.features.features.length;
    document.getElementById('extract-status').textContent = '手动绘制完成，共 ' + count + ' 个多边形';
    document.getElementById('next-btn').disabled = false;
  },

  cancelDrawing: function() {
    Extraction.stopDrawing();
    Extraction.showResults(); // 重绘已有结果
    document.getElementById('extract-status').textContent = '已取消绘制，点击「开始绘制」重新描画';
  },

  stopDrawing: function() {
    var map = AppState.mapInstance;
    if (map) {
      map.removeEventListener('click', Extraction.onMapClick);
      var container = map.getContainer();
      container.classList.remove('extract-crosshair');
    }

    Extraction.clearDrawMarkers();
    if (Extraction.drawPolyline && map) {
      map.removeOverLay(Extraction.drawPolyline);
      Extraction.drawPolyline = null;
    }

    Extraction.isDrawing = false;
    Extraction.drawPoints = [];

    document.getElementById('draw-start-btn').disabled = false;
    document.getElementById('draw-finish-btn').disabled = true;
    document.getElementById('draw-cancel-btn').disabled = true;
  },

  clearDrawMarkers: function() {
    var map = AppState.mapInstance;
    if (!map) return;
    for (var i = 0; i < Extraction.drawMarkers.length; i++) {
      map.removeOverLay(Extraction.drawMarkers[i]);
    }
    Extraction.drawMarkers = [];
  }
};
