// js/registration.js
"use strict";

var Registration = {
  imageMap: null,
  regMap: null,
  imagePoints: [],
  mapPoints: [],

  init: function() {
    // 显示已上传的图片
    var canvas = document.getElementById('reg-image-canvas');
    var img = new Image();
    img.onerror = function() { console.error('图片加载失败'); };
    img.onload = function() {
      canvas.width = img.width;
      canvas.height = img.height;
      Registration.fitCanvasToContainer(canvas);
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      Registration.imageMap = canvas;
    };
    img.src = AppState.image.dataUrl;

    // 创建右侧天地图
    Registration.regMap = MapModule.createMap('reg-map-container');

    // 绑定点击事件
    Registration.bindEvents();

    // 重置控制点
    Registration.imagePoints = [];
    Registration.mapPoints = [];
    AppState.controlPoints = [];
    Registration.renderPointLists();
    Registration.checkReady();
  },

  fitCanvasToContainer: function(canvas) {
    var container = document.getElementById('reg-image-container');
    var maxW = container.clientWidth - 20;
    var maxH = container.clientHeight - 20;
    var scale = Math.min(maxW / canvas.width, maxH / canvas.height, 1);
    canvas.style.width = (canvas.width * scale) + 'px';
    canvas.style.height = (canvas.height * scale) + 'px';
  },

  bindEvents: function() {
    var canvas = document.getElementById('reg-image-canvas');

    // 左侧：点击图片标记控制点
    canvas.addEventListener('click', function(e) {
      var rect = canvas.getBoundingClientRect();
      var scaleX = canvas.width / rect.width;
      var scaleY = canvas.height / rect.height;
      var imageX = (e.clientX - rect.left) * scaleX;
      var imageY = (e.clientY - rect.top) * scaleY;

      Registration.imagePoints.push({imageX: imageX, imageY: imageY});
      Registration.drawImageMarker(imageX, imageY);
      Registration.syncControlPoints();
    });

    // 右侧：点击地图标记控制点
    Registration.regMap.addEventListener('click', function(e) {
      var lngLat = e.lnglat;
      Registration.mapPoints.push({lng: lngLat.getLng(), lat: lngLat.getLat()});
      MapModule.addMarker(Registration.regMap, lngLat.getLng(), lngLat.getLat(),
        '控制点 ' + Registration.mapPoints.length);
      Registration.syncControlPoints();
    });
  },

  drawImageMarker: function(x, y) {
    var canvas = document.getElementById('reg-image-canvas');
    var ctx = canvas.getContext('2d');
    var rect = canvas.getBoundingClientRect();
    var scaleX = rect.width / canvas.width;
    var scaleY = rect.height / canvas.height;

    ctx.fillStyle = '#ff0000';
    ctx.beginPath();
    ctx.arc(x, y, 8 / scaleX, 0, 2 * Math.PI);
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.font = (14 / scaleX) + 'px sans-serif';
    ctx.fillText(Registration.imagePoints.length, x + 10 / scaleX, y - 5 / scaleY);
  },

  syncControlPoints: function() {
    var count = Math.min(Registration.imagePoints.length, Registration.mapPoints.length);
    AppState.controlPoints = [];
    for (var i = 0; i < count; i++) {
      AppState.controlPoints.push({
        imageX: Registration.imagePoints[i].imageX,
        imageY: Registration.imagePoints[i].imageY,
        lng: Registration.mapPoints[i].lng,
        lat: Registration.mapPoints[i].lat
      });
    }
    Registration.renderPointLists();
    Registration.checkReady();
  },

  renderPointLists: function() {
    var html = '';
    for (var i = 0; i < Registration.imagePoints.length; i++) {
      html += '<span style="color:red">● 图' + (i+1) + ': (' +
        Registration.imagePoints[i].imageX.toFixed(0) + ', ' +
        Registration.imagePoints[i].imageY.toFixed(0) + ')</span> ';
    }
    document.getElementById('image-points').innerHTML = html || '尚未标记';

    html = '';
    for (var j = 0; j < Registration.mapPoints.length; j++) {
      html += '<span style="color:blue">● 地图' + (j+1) + ': (' +
        Registration.mapPoints[j].lng.toFixed(4) + ', ' +
        Registration.mapPoints[j].lat.toFixed(4) + ')</span> ';
    }
    document.getElementById('map-points').innerHTML = html || '尚未标记';

    document.getElementById('next-btn').disabled = AppState.controlPoints.length < 2;
  },

  checkReady: function() {
    if (AppState.controlPoints.length >= 2) {
      AppState.transformMatrix = Affine.computeMatrix(AppState.controlPoints);
      if (!AppState.transformMatrix) {
        document.getElementById('image-points').innerHTML +=
          '<br><span style="color:red">⚠ 无法计算变换矩阵，请调整控制点</span>';
      }
    }
  }
};
