// js/app.js
"use strict";

// === 错误处理 ===
window.onerror = function(msg, url, line) {
  console.error('应用错误:', msg, 'at', url, 'line', line);
  var workspace = document.getElementById('workspace');
  if (workspace) {
    var errorDiv = document.createElement('div');
    errorDiv.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#ea4335;color:#fff;padding:12px 24px;z-index:9999;';
    errorDiv.textContent = '发生了未预期的错误，请刷新页面重试。错误: ' + msg;
    workspace.appendChild(errorDiv);
    setTimeout(function() { errorDiv.remove(); }, 5000);
  }
  return false;
};

// WASM 支持检测（在 DOM 加载前检查，避免白屏）
if (typeof WebAssembly === 'undefined') {
  document.addEventListener('DOMContentLoaded', function() {
    var workspace = document.getElementById('workspace');
    if (workspace) {
      workspace.innerHTML = '<div style="padding:48px;text-align:center;color:#ea4335;">' +
        '<h2>浏览器不支持</h2>' +
        '<p>此工具需要 WebAssembly 支持，请使用 Chrome / Edge / Firefox 最新版本。</p>' +
        '</div>';
    }
  });
}

// === 全局应用状态 ===
var AppState = {
  currentStep: 1,

  image: {
    file: null,
    dataUrl: null,
    width: 0,
    height: 0
  },

  controlPoints: [],
  transformMatrix: null,

  features: {
    type: 'FeatureCollection',
    features: []
  },

  editing: {
    featureId: null,
    mode: null
  },

  undoStack: [],
  redoStack: [],
  mapInstance: null
};

// === 步骤导航 ===
var StepNavigator = {
  goTo: function(step) {
    if (step < 1 || step > 6) return;

    // 前置条件验证
    if (step > 1 && !AppState.image.dataUrl) {
      alert('请先上传图片');
      return;
    }
    if (step > 2 && AppState.controlPoints.length < 2) {
      alert('请至少标记 2 对控制点');
      return;
    }
    if (step > 3 && !AppState.transformMatrix) {
      alert('配准失败，请返回上一步重新标记控制点');
      return;
    }
    if (step > 4 && AppState.features.features.length === 0) {
      alert('请先提取边界');
      return;
    }

    // 隐藏所有面板
    document.querySelectorAll('.step-panel').forEach(function(p) {
      p.classList.remove('active');
    });

    // 显示目标面板
    var panel = document.getElementById('step-' + step);
    if (panel) panel.classList.add('active');

    // 更新步骤指示器
    document.querySelectorAll('.step').forEach(function(s) {
      var sStep = parseInt(s.dataset.step);
      s.classList.remove('active', 'done');
      if (sStep === step) s.classList.add('active');
      if (sStep < step) s.classList.add('done');
    });

    AppState.currentStep = step;

    // 更新导航按钮
    document.getElementById('prev-btn').disabled = (step === 1);
    document.getElementById('step-label').textContent = '步骤 ' + step + '/6';

    // 步骤初始化
    StepNavigator.onEnter(step);
  },

  next: function() { StepNavigator.goTo(AppState.currentStep + 1); },
  prev: function() { StepNavigator.goTo(AppState.currentStep - 1); },

  onEnter: function(step) {
    switch (step) {
      case 1:
        Uploader.init();
        break;
      case 2:
        Registration.init();
        break;
      case 3:
        if (AppState.mapInstance) {
          AppState.mapInstance.destroy();
        }
        AppState.mapInstance = MapModule.createMap('overlay-map-container');
        Overlay.init();
        break;
      case 4:
        if (AppState.mapInstance) {
          AppState.mapInstance.destroy();
        }
        AppState.mapInstance = MapModule.createMap('extract-map-container');
        Extraction.init();
        break;
      case 5:
        if (AppState.mapInstance) {
          AppState.mapInstance.destroy();
        }
        AppState.mapInstance = MapModule.createMap('edit-map-container');
        Editing.init();
        break;
      case 6:
        if (AppState.mapInstance) {
          AppState.mapInstance.destroy();
        }
        AppState.mapInstance = MapModule.createMap('export-map-container');
        Exporter.init();
        break;
    }
  }
};

// === 叠图确认模块 ===
var Overlay = {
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

    Overlay.addImageOverlay(map, corners);
    MapModule.fitBounds(map, corners);

    var slider = document.getElementById('opacity-slider');
    slider.addEventListener('input', function() {
      if (Overlay.imageOverlay) {
        Overlay.imageOverlay.setOpacity(parseInt(this.value) / 100);
      }
    });

    document.getElementById('next-btn').disabled = false;
  },

  addImageOverlay: function(map, corners) {
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));

    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {
      opacity: 0.5
    });
    map.addOverLay(imgOverlay);
    Overlay.imageOverlay = imgOverlay;
  }
};

// === 入口 ===
document.addEventListener('DOMContentLoaded', function() {
  // 如果 WASM 不支持，之前的检测已替换 workspace，跳过后续
  if (typeof WebAssembly === 'undefined') return;

  document.getElementById('prev-btn').addEventListener('click', StepNavigator.prev);
  document.getElementById('next-btn').addEventListener('click', StepNavigator.next);
  StepNavigator.goTo(1);
});
