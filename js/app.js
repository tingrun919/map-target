// 全局应用状态
var AppState = {
  // 当前步骤 (1-6)
  currentStep: 1,

  // 图片数据
  image: {
    file: null,          // 原始 File 对象
    dataUrl: null,       // base64 data URL
    width: 0,
    height: 0
  },

  // 控制点配准
  controlPoints: [],     // [{imageX, imageY, lng, lat}, ...]

  // 仿射变换矩阵 [a, b, c, d, e, f]
  // x' = a*x + b*y + c
  // y' = d*x + e*y + f
  transformMatrix: null,

  // 提取的多边形要素 (GeoJSON FeatureCollection)
  features: {
    type: 'FeatureCollection',
    features: []
  },

  // 编辑状态
  editing: {
    featureId: null,     // 当前编辑的要素 ID
    mode: null           // 'move-vertex' | 'add-vertex' | null
  },

  // 撤销栈
  undoStack: [],
  redoStack: [],

  // 地图实例引用
  mapInstance: null
};

// 步骤导航
var StepNavigator = {
  goTo: function(step) {
    if (step < 1 || step > 6) return;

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

    // 更新按钮状态
    document.getElementById('prev-btn').disabled = (step === 1);
    document.getElementById('next-btn').disabled = (step === 6);
    document.getElementById('step-label').textContent = '步骤 ' + step + '/6';

    // 步骤初始化钩子
    StepNavigator.onEnter(step);
  },

  next: function() { StepNavigator.goTo(AppState.currentStep + 1); },
  prev: function() { StepNavigator.goTo(AppState.currentStep - 1); },

  onEnter: function(step) {
    switch (step) {
      case 1: Uploader.init(); break;
      case 2: Registration.init(); break;
      case 3: Overlay.init(); break;
      case 4: Extraction.init(); break;
      case 5: Editing.init(); break;
      case 6: Exporter.init(); break;
    }
  }
};

// 入口
document.addEventListener('DOMContentLoaded', function() {
  document.getElementById('prev-btn').addEventListener('click', StepNavigator.prev);
  document.getElementById('next-btn').addEventListener('click', StepNavigator.next);
  StepNavigator.goTo(1);
});
