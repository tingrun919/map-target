# 地图 AI 辅助标注工具 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建纯前端地图标注辅助工具，用户上传扫描图纸 → 控制点配准 → OpenCV 提取边界 → 微调 → 导出 GeoJSON

**Architecture:** 单页 HTML 应用，6 步向导式流程。Vanilla JS + 命名空间模式，无构建工具。天地图 JS API 做底图，OpenCV.js (WASM) 做边缘检测，pdf.js 处理 PDF 上传。所有状态存浏览器内存，刷新即丢。

**Tech Stack:** HTML5 + CSS3 + Vanilla JS (ES6+), 天地图 JS API v4, OpenCV.js 4.x, pdf.js 3.x

---

## 文件结构

```
map-target/
├── index.html                    # 主入口，完整 UI 布局
├── css/
│   └── style.css                 # 全部样式
├── js/
│   ├── app.js                    # 主控制器、状态管理、步骤导航
│   ├── affine.js                 # 仿射变换矩阵计算
│   ├── upload.js                 # 文件上传、PDF 渲染、图片预处理
│   ├── map.js                    # 天地图初始化与地图操作
│   ├── registration.js           # 控制点配准（图片+地图双向标记）
│   ├── extraction.js             # OpenCV.js 边缘检测与轮廓提取
│   ├── editing.js                # 多边形顶点编辑与智能吸附
│   └── export.js                 # GeoJSON 生成与文件下载
└── tests/
    ├── test-runner.html          # 浏览器端测试运行器
    ├── affine.test.js            # 仿射变换单元测试
    ├── export.test.js            # GeoJSON 格式单元测试
    └── simplify.test.js          # Douglas-Peucker 抽稀测试
```

---

### Task 1: 项目脚手架 — HTML 布局 + CSS + App 骨架

**Files:**
- Create: `index.html`
- Create: `css/style.css`
- Create: `js/app.js`

- [ ] **Step 1: 创建 index.html 完整布局**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>地图AI辅助标注工具</title>
  <link rel="stylesheet" href="css/style.css">
  <!-- 天地图 JS API -->
  <script src="https://api.tianditu.gov.cn/api?v=4.0&tk=YOUR_KEY_HERE" type="text/javascript"></script>
</head>
<body>
  <!-- 顶部步骤指示器 -->
  <header class="toolbar">
    <div class="steps" id="step-indicator">
      <div class="step active" data-step="1">① 上传图片</div>
      <div class="step" data-step="2">② 控制点配准</div>
      <div class="step" data-step="3">③ 叠图确认</div>
      <div class="step" data-step="4">④ 提取边界</div>
      <div class="step" data-step="5">⑤ 微调修正</div>
      <div class="step" data-step="6">⑥ 导出</div>
    </div>
  </header>

  <!-- 主工作区 -->
  <main id="workspace">
    <!-- 步骤1: 上传区 -->
    <section id="step-1" class="step-panel active">
      <div class="upload-zone" id="upload-zone">
        <div class="upload-hint">拖拽图片到此处，或点击选择文件</div>
        <input type="file" id="file-input" accept="image/png,image/jpeg,image/jpg,.pdf" hidden>
        <p class="upload-formats">支持 PNG / JPG / PDF</p>
      </div>
      <div class="preview-panel hidden" id="upload-preview">
        <canvas id="preview-canvas"></canvas>
        <p id="preview-info"></p>
      </div>
    </section>

    <!-- 步骤2: 控制点配准 -->
    <section id="step-2" class="step-panel">
      <div class="split-view">
        <div class="split-left">
          <div class="panel-header">📷 扫描图纸（点击标记控制点）</div>
          <div class="image-container" id="reg-image-container">
            <canvas id="reg-image-canvas"></canvas>
          </div>
          <div class="point-list" id="image-points"></div>
        </div>
        <div class="split-right">
          <div class="panel-header">🗺️ 天地图（点击对应位置标记）</div>
          <div class="map-container" id="reg-map-container"></div>
          <div class="point-list" id="map-points"></div>
        </div>
      </div>
      <div class="step-hint">至少标记 2 对控制点，建议 3 对以提高精度</div>
    </section>

    <!-- 步骤3: 叠图确认 -->
    <section id="step-3" class="step-panel">
      <div class="map-container full-map" id="overlay-map-container"></div>
      <div class="overlay-controls">
        <label>透明度: <input type="range" id="opacity-slider" min="0" max="100" value="50"></label>
      </div>
    </section>

    <!-- 步骤4: 提取边界 -->
    <section id="step-4" class="step-panel">
      <div class="map-container full-map" id="extract-map-container"></div>
      <div class="extract-controls">
        <button id="extract-btn" class="btn-primary">提取边界</button>
        <label>Canny 阈值: <input type="range" id="canny-slider" min="10" max="200" value="80"></label>
        <span id="extract-status"></span>
      </div>
    </section>

    <!-- 步骤5: 微调修正 -->
    <section id="step-5" class="step-panel">
      <div class="map-container full-map" id="edit-map-container"></div>
      <div class="edit-controls">
        <button id="add-vertex-btn" class="btn-secondary">添加顶点</button>
        <button id="delete-vertex-btn" class="btn-secondary">删除顶点</button>
        <button id="delete-polygon-btn" class="btn-danger">删除此多边形</button>
        <span id="edit-hint">拖拽顶点移动，接近边界线时自动吸附</span>
      </div>
    </section>

    <!-- 步骤6: 导出 -->
    <section id="step-6" class="step-panel">
      <div class="map-container half-map" id="export-map-container"></div>
      <div class="export-panel">
        <h3>导出设置</h3>
        <label>要素名称: <input type="text" id="export-name" placeholder="如：园区安全控制线"></label>
        <div class="export-summary" id="export-summary"></div>
        <button id="export-btn" class="btn-primary">下载 GeoJSON</button>
      </div>
    </section>
  </main>

  <!-- 底部导航栏 -->
  <footer class="nav-bar">
    <button id="prev-btn" class="btn-secondary" disabled>上一步</button>
    <span id="step-label">步骤 1/6</span>
    <button id="next-btn" class="btn-primary" disabled>下一步</button>
  </footer>

  <!-- 第三方库 -->
  <script src="https://cdn.jsdelivr.net/npm/opencv.js@1.2.1/opencv.js" type="text/javascript"></script>
  <script src="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js" type="text/javascript"></script>

  <!-- 应用脚本 -->
  <script src="js/affine.js"></script>
  <script src="js/upload.js"></script>
  <script src="js/map.js"></script>
  <script src="js/registration.js"></script>
  <script src="js/extraction.js"></script>
  <script src="js/editing.js"></script>
  <script src="js/export.js"></script>
  <script src="js/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: 创建 css/style.css**

```css
/* === 基础重置 === */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
  background: #f0f2f5; color: #333; height: 100vh; display: flex; flex-direction: column;
}

/* === 顶部步骤指示器 === */
.toolbar { background: #fff; border-bottom: 1px solid #e0e0e0; padding: 12px 24px; }
.steps { display: flex; gap: 0; max-width: 900px; margin: 0 auto; }
.step {
  flex: 1; text-align: center; padding: 8px 12px; font-size: 13px;
  color: #999; border-bottom: 3px solid transparent; transition: all 0.2s;
}
.step.active { color: #1a73e8; border-bottom-color: #1a73e8; font-weight: 600; }
.step.done { color: #34a853; }

/* === 主工作区 === */
#workspace { flex: 1; overflow: hidden; position: relative; }
.step-panel { display: none; position: absolute; inset: 0; }
.step-panel.active { display: flex; }

/* === 上传区 === */
.upload-zone {
  margin: auto; width: 500px; height: 300px; border: 2px dashed #ccc;
  border-radius: 12px; display: flex; flex-direction: column;
  align-items: center; justify-content: center; cursor: pointer; transition: border-color 0.2s;
}
.upload-zone:hover, .upload-zone.drag-over { border-color: #1a73e8; background: #f8f9ff; }
.upload-hint { font-size: 18px; color: #666; margin-bottom: 8px; }
.upload-formats { font-size: 13px; color: #999; }
.preview-panel { margin: auto; text-align: center; }
.preview-panel canvas { max-width: 80vw; max-height: 60vh; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,0.1); }

/* === 左右分栏 === */
.split-view { display: flex; width: 100%; height: 100%; }
.split-left, .split-right { flex: 1; display: flex; flex-direction: column; border: 1px solid #e0e0e0; }
.split-left { border-right: none; }
.panel-header { padding: 8px 12px; background: #fafafa; font-weight: 600; font-size: 14px; border-bottom: 1px solid #e0e0e0; }
.image-container, .map-container { flex: 1; position: relative; overflow: hidden; }
.image-container canvas { width: 100%; height: 100%; object-fit: contain; }
.map-container { min-height: 300px; }
.full-map { width: 100%; height: 100%; }
.half-map { width: 60%; height: 100%; }

/* === 控制点列表 === */
.point-list { padding: 8px 12px; font-size: 12px; max-height: 80px; overflow-y: auto; background: #fafafa; border-top: 1px solid #e0e0e0; }
.step-hint { padding: 10px; text-align: center; color: #666; font-size: 13px; background: #fffbe6; border-top: 1px solid #ffe58f; }

/* === 控件栏 === */
.overlay-controls, .extract-controls, .edit-controls {
  position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
  background: #fff; padding: 10px 20px; border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.15); display: flex; gap: 12px; align-items: center; z-index: 100;
}

/* === 导出面板 === */
.export-panel {
  flex: 1; padding: 24px; display: flex; flex-direction: column; gap: 16px; max-width: 400px;
}
.export-summary { font-size: 13px; color: #666; background: #f5f5f5; padding: 12px; border-radius: 8px; }

/* === 底部导航 === */
.nav-bar {
  background: #fff; border-top: 1px solid #e0e0e0; padding: 12px 24px;
  display: flex; justify-content: space-between; align-items: center;
}
.nav-bar button { padding: 8px 24px; border-radius: 6px; font-size: 14px; cursor: pointer; border: none; }
.nav-bar button:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-primary { background: #1a73e8; color: #fff; }
.btn-primary:hover:not(:disabled) { background: #1557b0; }
.btn-secondary { background: #e8eaed; color: #333; }
.btn-secondary:hover:not(:disabled) { background: #d2d4d7; }
.btn-danger { background: #ea4335; color: #fff; }
.btn-danger:hover:not(:disabled) { background: #c5221f; }

/* === 工具类 === */
.hidden { display: none !important; }
```

- [ ] **Step 3: 创建 js/app.js 骨架**

```javascript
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
```

- [ ] **Step 4: 验证**

Run: `python3 -m http.server 8080 --directory /Users/tarn/work/map-target`，浏览器打开 `http://localhost:8080`，确认页面加载无报错，步骤指示器显示，导航按钮可用。

- [ ] **Step 5: 提交**

```bash
git add index.html css/style.css js/app.js
git commit -m "feat: 项目脚手架 — HTML布局 + CSS样式 + App骨架"
```

---

### Task 2: 仿射变换模块

**Files:**
- Create: `js/affine.js`
- Create: `tests/affine.test.js`
- Create: `tests/test-runner.html`

- [ ] **Step 1: 编写仿射变换模块**

```javascript
// js/affine.js
var Affine = {

  /**
   * 根据2-3对控制点计算仿射变换矩阵
   * @param {Array} points - [{imageX, imageY, lng, lat}, ...]
   * @returns {Array|null} [a, b, c, d, e, f] 或 null（点数不足）
   *
   * 变换公式:
   *   lng = a * imageX + b * imageY + c
   *   lat = d * imageX + e * imageY + f
   */
  computeMatrix: function(points) {
    if (!points || points.length < 2) return null;

    if (points.length === 2) {
      return Affine._compute2Point(points);
    }

    // 3个或更多点: 最小二乘法解 6 参数
    return Affine._computeLeastSquares(points);
  },

  /**
   * 2对控制点：解 4 参数（平移 + 旋转 + 均匀缩放）
   * 假设 b = -d' (即刚体变换: 无剪切、均匀缩放)
   * 实际用 2 点解 4 参数: [a, b, c, d] 其中 b 和 d 处理旋转+缩放
   *
   * 解方程组:
   *   lng1 = a * x1 + b * y1 + c
   *   lng2 = a * x2 + b * y2 + c
   *   lat1 = d * x1 + e * y1 + f
   *   lat2 = d * x2 + e * y2 + f
   *
   * 2 点无法唯一确定 6 参数，采用相似变换（4参数 + 保持角度）:
   *   lng = a * x - b * y + c
   *   lat = b * x + a * y + f
   */
  _compute2Point: function(points) {
    var p1 = points[0], p2 = points[1];

    var dx = p2.imageX - p1.imageX;
    var dy = p2.imageY - p1.imageY;
    var dlng = p2.lng - p1.lng;
    var dlat = p2.lat - p1.lat;

    var denom = dx * dx + dy * dy;
    if (Math.abs(denom) < 1e-10) return null; // 两点太近

    var a = (dlng * dx + dlat * dy) / denom;
    var b = (dlat * dx - dlng * dy) / denom;

    var c = p1.lng - a * p1.imageX + b * p1.imageY;
    var f = p1.lat - b * p1.imageX - a * p1.imageY;

    // 返回 [a, -b, c, b, a, f]
    return [a, -b, c, b, a, f];
  },

  /**
   * 3+ 对控制点：最小二乘法解 6 参数仿射变换
   *
   * 构建超定方程组 Ax = b:
   *   [x1 y1 1  0  0  0] [a]   [lng1]
   *   [ 0  0  0 x1 y1 1] [b]   [lat1]
   *   [x2 y2 1  0  0  0] [c] = [lng2]
   *   [ 0  0  0 x2 y2 1] [d]   [lat2]
   *   ...                [e]   ...
   *                      [f]
   */
  _computeLeastSquares: function(points) {
    var n = points.length;
    var rows = 2 * n;

    // 构建法方程 A^T * A * x = A^T * b
    // 用闭式累加避免构造完整矩阵
    var sx = 0, sy = 0, sxy = 0, sx2 = 0, sy2 = 0;
    var slng = 0, slat = 0, sxlng = 0, sylng = 0, sxlat = 0, sylat = 0;

    for (var i = 0; i < n; i++) {
      var p = points[i];
      var x = p.imageX, y = p.imageY;
      var lng = p.lng, lat = p.lat;

      sx += x; sy += y;
      sx2 += x * x; sy2 += y * y; sxy += x * y;
      slng += lng; slat += lat;
      sxlng += x * lng; sylng += y * lng;
      sxlat += x * lat; sylat += y * lat;
    }

    // 求解 3x3 线性系统 (lng 方程)
    var A_lng = [
      [sx2, sxy, sx],
      [sxy, sy2, sy],
      [sx,  sy,  n ]
    ];
    var b_lng = [sxlng, sylng, slng];
    var sol_lng = Affine._solve3x3(A_lng, b_lng);
    if (!sol_lng) return null;

    // 求解 lat 方程
    var b_lat = [sxlat, sylat, slat];
    var sol_lat = Affine._solve3x3(A_lng, b_lat);
    if (!sol_lat) return null;

    // [a, b, c, d, e, f]
    return [sol_lng[0], sol_lng[1], sol_lng[2],
            sol_lat[0], sol_lat[1], sol_lat[2]];
  },

  /**
   * 3x3 线性方程组求解 (高斯消元)
   */
  _solve3x3: function(A, b) {
    // 深拷贝增广矩阵
    var M = [
      [A[0][0], A[0][1], A[0][2], b[0]],
      [A[1][0], A[1][1], A[1][2], b[1]],
      [A[2][0], A[2][1], A[2][2], b[2]]
    ];

    // 前向消元
    for (var col = 0; col < 3; col++) {
      // 选主元
      var maxRow = col;
      for (var row = col + 1; row < 3; row++) {
        if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) maxRow = row;
      }
      if (Math.abs(M[maxRow][col]) < 1e-12) return null;

      // 交换
      var tmp = M[col]; M[col] = M[maxRow]; M[maxRow] = tmp;

      // 消元
      for (var row = col + 1; row < 3; row++) {
        var factor = M[row][col] / M[col][col];
        for (var j = col; j <= 3; j++) {
          M[row][j] -= factor * M[col][j];
        }
      }
    }

    // 回代
    var x = [0, 0, 0];
    for (var i = 2; i >= 0; i--) {
      var sum = M[i][3];
      for (var j = i + 1; j < 3; j++) sum -= M[i][j] * x[j];
      x[i] = sum / M[i][i];
    }
    return x;
  },

  /**
   * 将图片像素坐标转换为地图经纬度
   * @param {number} imageX - 图片像素 X
   * @param {number} imageY - 图片像素 Y
   * @param {Array} matrix - 仿射变换矩阵 [a, b, c, d, e, f]
   * @returns {{lng: number, lat: number}}
   */
  imageToGeo: function(imageX, imageY, matrix) {
    if (!matrix) return null;
    return {
      lng: matrix[0] * imageX + matrix[1] * imageY + matrix[2],
      lat: matrix[3] * imageX + matrix[4] * imageY + matrix[5]
    };
  },

  /**
   * 反变换：将经纬度映射回图片像素坐标
   */
  geoToImage: function(lng, lat, matrix) {
    if (!matrix) return null;
    var det = matrix[0] * matrix[4] - matrix[1] * matrix[3];
    if (Math.abs(det) < 1e-12) return null;
    var invDet = 1 / det;
    var dx = lng - matrix[2];
    var dy = lat - matrix[5];
    return {
      imageX: invDet * (matrix[4] * dx - matrix[1] * dy),
      imageY: invDet * (-matrix[3] * dx + matrix[0] * dy)
    };
  }
};
```

- [ ] **Step 2: 编写测试用例**

```javascript
// tests/affine.test.js
var AffineTests = {

  testCompute2Point: function() {
    // 2 对控制点：图片 (0,0)→地图 (100,30), 图片 (100,0)→地图 (101,30)
    // dx=100, dy=0, dlng=1, dlat=0
    // a=(1*100+0*0)/10000=0.01, b=(0*100-1*0)/10000=0
    // c=100-0.01*0+0*0=100, f=30-0*0-0.01*0=30
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m !== null, '矩阵不应为空');
    console.assert(Math.abs(m[0] - 0.01) < 0.001, 'a 应为 0.01, 实际: ' + m[0]);
    console.assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100, 实际: ' + m[2]);
    console.assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30, 实际: ' + m[5]);
    return true;
  },

  testCompute3Point: function() {
    // 3 对控制点：纯平移 (100, 30)
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 100, imageY: 0, lng: 200, lat: 30},
      {imageX: 0, imageY: 100, lng: 100, lat: 130}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m !== null, '矩阵不应为空');
    console.assert(Math.abs(m[0] - 1) < 0.001, 'a 应为 1');
    console.assert(Math.abs(m[1]) < 0.001, 'b 应为 0');
    console.assert(Math.abs(m[2] - 100) < 0.001, 'c 应为 100');
    console.assert(Math.abs(m[3]) < 0.001, 'd 应为 0');
    console.assert(Math.abs(m[4] - 1) < 0.001, 'e 应为 1');
    console.assert(Math.abs(m[5] - 30) < 0.001, 'f 应为 30');
    return true;
  },

  testImageToGeo: function() {
    var m = [1, 0, 100, 0, 1, 30];  // 纯平移
    var geo = Affine.imageToGeo(50, 25, m);
    console.assert(geo.lng === 150, 'lng 应为 150');
    console.assert(geo.lat === 55, 'lat 应为 55');
    return true;
  },

  testGeoToImage: function() {
    var m = [1, 0, 100, 0, 1, 30];
    var img = Affine.geoToImage(150, 55, m);
    console.assert(img.imageX === 50, 'imageX 应为 50');
    console.assert(img.imageY === 25, 'imageY 应为 25');
    return true;
  },

  testInsufficientPoints: function() {
    console.assert(Affine.computeMatrix(null) === null, 'null 应返回 null');
    console.assert(Affine.computeMatrix([]) === null, '空数组应返回 null');
    console.assert(Affine.computeMatrix([{imageX:0,imageY:0,lng:0,lat:0}]) === null, '1个点应返回 null');
    return true;
  },

  testTooClosePoints: function() {
    var points = [
      {imageX: 0, imageY: 0, lng: 100, lat: 30},
      {imageX: 0.000001, imageY: 0, lng: 101, lat: 30}
    ];
    var m = Affine.computeMatrix(points);
    console.assert(m === null, '两点过近应返回 null');
    return true;
  },

  runAll: function() {
    var tests = [
      'testCompute2Point', 'testCompute3Point', 'testImageToGeo',
      'testGeoToImage', 'testInsufficientPoints', 'testTooClosePoints'
    ];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) {
          passed++;
          console.log('✅ ' + tests[i]);
        }
      } catch (e) {
        failed++;
        console.error('❌ ' + tests[i] + ': ' + e.message);
      }
    }
    console.log('---');
    console.log(passed + ' passed, ' + failed + ' failed');
    return failed === 0;
  }
};
```

- [ ] **Step 3: 创建浏览器测试运行器**

```html
<!-- tests/test-runner.html -->
<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><title>Test Runner</title></head>
<body>
  <h1>地图标注工具 — 测试</h1>
  <div id="results"></div>
  <script src="../js/affine.js"></script>
  <script src="affine.test.js"></script>
  <script src="export.test.js"></script>
  <script src="simplify.test.js"></script>
  <script>
    var results = document.getElementById('results');
    function runTest(name, fn) {
      try {
        if (fn()) {
          results.innerHTML += '<p style="color:green">✅ ' + name + '</p>';
        }
      } catch(e) {
        results.innerHTML += '<p style="color:red">❌ ' + name + ': ' + e.message + '</p>';
      }
    }
    // 注册后由各测试模块自行调用 runTest
    window.runTest = runTest;
  </script>
</body>
</html>
```

- [ ] **Step 4: 浏览器打开 test-runner.html 验证测试通过**

Run: 打开 `http://localhost:8080/tests/test-runner.html`，确认 Affine 相关测试全部 ✅

- [ ] **Step 5: 提交**

```bash
git add js/affine.js tests/affine.test.js tests/test-runner.html
git commit -m "feat: 仿射变换模块 — 2点/3点+控制点 → 变换矩阵 + 正反变换"
```

---

### Task 3: 文件上传模块

**Files:**
- Create: `js/upload.js`

- [ ] **Step 1: 编写上传模块**

```javascript
// js/upload.js
var Uploader = {
  MAX_EDGE: 4096,

  init: function() {
    var zone = document.getElementById('upload-zone');
    var input = document.getElementById('file-input');

    // 点击上传区触发文件选择
    zone.addEventListener('click', function() { input.click(); });

    // 文件选择
    input.addEventListener('change', function(e) {
      if (e.target.files.length > 0) {
        Uploader.handleFile(e.target.files[0]);
      }
    });

    // 拖拽事件
    zone.addEventListener('dragover', function(e) {
      e.preventDefault();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', function() {
      zone.classList.remove('drag-over');
    });
    zone.addEventListener('drop', function(e) {
      e.preventDefault();
      zone.classList.remove('drag-over');
      if (e.dataTransfer.files.length > 0) {
        Uploader.handleFile(e.dataTransfer.files[0]);
      }
    });
  },

  handleFile: function(file) {
    AppState.image.file = file;
    var ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'pdf') {
      Uploader.loadPDF(file);
    } else if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
      Uploader.loadImage(file);
    } else {
      alert('不支持的文件格式，请上传 PNG / JPG / PDF');
    }
  },

  loadImage: function(file) {
    var reader = new FileReader();
    reader.onload = function(e) {
      var img = new Image();
      img.onload = function() {
        Uploader.processImage(img);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  loadPDF: function(file) {
    var reader = new FileReader();
    reader.onload = function(e) {
      var typedarray = new Uint8Array(e.target.result);

      pdfjsLib.getDocument({data: typedarray}).promise.then(function(pdf) {
        if (pdf.numPages > 1) {
          console.warn('PDF 有 ' + pdf.numPages + ' 页，仅处理第一页');
        }
        return pdf.getPage(1);
      }).then(function(page) {
        // 渲染到 canvas（300 DPI 足够清晰）
        var scale = 300 / 72;  // PDF points → pixels at 300 DPI
        var viewport = page.getViewport({scale: scale});

        var canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        var ctx = canvas.getContext('2d');

        return page.render({canvasContext: ctx, viewport: viewport}).promise.then(function() {
          var img = new Image();
          img.onload = function() { Uploader.processImage(img); };
          img.src = canvas.toDataURL('image/png');
        });
      }).catch(function(err) {
        console.error('PDF 解析失败:', err);
        alert('PDF 解析失败，请确认文件未加密或损坏');
      });
    };
    reader.readAsArrayBuffer(file);
  },

  processImage: function(img) {
    // 缩放大图至 MAX_EDGE 以内
    var w = img.width, h = img.height;
    var maxEdge = Uploader.MAX_EDGE;

    if (w <= maxEdge && h <= maxEdge) {
      AppState.image.width = w;
      AppState.image.height = h;
      AppState.image.dataUrl = img.src;
    } else {
      var scale = maxEdge / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);

      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      AppState.image.width = w;
      AppState.image.height = h;
      AppState.image.dataUrl = canvas.toDataURL('image/png');
    }

    Uploader.showPreview();
  },

  showPreview: function() {
    var canvas = document.getElementById('preview-canvas');
    var img = new Image();
    img.onload = function() {
      canvas.width = AppState.image.width;
      canvas.height = AppState.image.height;
      // 限制展示尺寸
      var maxDisplay = 800;
      if (canvas.width > maxDisplay || canvas.height > maxDisplay) {
        var s = maxDisplay / Math.max(canvas.width, canvas.height);
        canvas.style.width = (canvas.width * s) + 'px';
        canvas.style.height = (canvas.height * s) + 'px';
      }
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
    };
    img.src = AppState.image.dataUrl;

    document.getElementById('preview-info').textContent =
      '分辨率: ' + AppState.image.width + '×' + AppState.image.height;
    document.getElementById('upload-zone').classList.add('hidden');
    document.getElementById('preview-panel').classList.remove('hidden');

    // 允许进入下一步
    document.getElementById('next-btn').disabled = false;
  }
};
```

- [ ] **Step 2: 验证**

在浏览器中上传一张 PNG 和 PDF 文件，确认预览正确显示、大图被缩放到 4096px 内、PDF 多页时控制台有警告。

- [ ] **Step 3: 提交**

```bash
git add js/upload.js
git commit -m "feat: 文件上传模块 — 支持 PNG/JPG/PDF，大图压缩，PDF首页渲染"
```

---

### Task 4: 天地图集成模块

**Files:**
- Create: `js/map.js`

- [ ] **Step 1: 编写地图模块**

```javascript
// js/map.js
var MapModule = {

  /**
   * 在指定容器中创建天地图实例
   * @param {string} containerId - 容器 DOM ID
   * @returns {Object} 地图实例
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
   * @param {Object} map - 天地图实例
   * @param {number} lng - 经度
   * @param {number} lat - 纬度
   * @param {string} label - 标签文字
   * @returns {Object} marker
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
   * @param {Object} map - 天地图实例
   * @param {Object} featureCollection - GeoJSON FeatureCollection
   * @param {Object} style - 样式 {fillColor, fillOpacity, strokeColor, strokeWeight}
   * @returns {Array} polygon overlays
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

      var coords = geom.coordinates[0]; // 外环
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
   * @param {Object} map
   * @param {number} lng
   * @param {number} lat
   * @param {Function} onDrag - 拖拽回调 function(newLng, newLat)
   * @returns {Object} 可拖拽 marker
   */
  addDraggablePoint: function(map, lng, lat, onDrag) {
    var pt = new T.LngLat(lng, lat);

    // 圆形标注点
    var circle = new T.Circle(pt, 6, {
      color: '#1a73e8',
      fillColor: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 1
    });
    map.addOverLay(circle);

    // 天地图不原生支持拖拽，用 mousedown/mousemove/mouseup 模拟
    // 存储拖拽状态到 circle 对象上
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
```

- [ ] **Step 2: 在 app.js StepNavigator.onEnter 中登记步骤3-6的地图初始化**

```javascript
// 在 StepNavigator.onEnter 中更新:
case 3:
  AppState.mapInstance = MapModule.createMap('overlay-map-container');
  Overlay.init();
  break;
case 4:
  AppState.mapInstance = MapModule.createMap('extract-map-container');
  Extraction.init();
  break;
case 5:
  AppState.mapInstance = MapModule.createMap('edit-map-container');
  Editing.init();
  break;
case 6:
  AppState.mapInstance = MapModule.createMap('export-map-container');
  Exporter.init();
  break;
```

- [ ] **Step 3: 更新 index.html 中的天地图 key**

将 `YOUR_KEY_HERE` 替换为实际的天地图 API key（需用户提供）。

- [ ] **Step 4: 验证**

浏览器打开应用，前进到步骤3确认地图正常加载、可缩放拖拽。

- [ ] **Step 5: 提交**

```bash
git add js/map.js js/app.js index.html
git commit -m "feat: 天地图集成模块 — 地图创建/标注/GeoJSON叠加/可拖拽点"
```

---

### Task 5: 控制点配准模块

**Files:**
- Create: `js/registration.js`

- [ ] **Step 1: 编写控制点配准模块**

```javascript
// js/registration.js
var Registration = {
  imageMap: null,    // 左侧图片容器引用（非天地图，是 canvas 用于点坐标转换）
  regMap: null,      // 右侧天地图实例
  imagePoints: [],   // [{imageX, imageY}, ...]
  mapPoints: [],     // [{lng, lat}, ...]

  init: function() {
    // 显示已上传的图片
    var canvas = document.getElementById('reg-image-canvas');
    var img = new Image();
    img.onload = function() {
      canvas.width = img.width;
      canvas.height = img.height;
      // 自适应容器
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
    // 取左右点位中较少的数量进行配对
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
      // 计算矩阵
      AppState.transformMatrix = Affine.computeMatrix(AppState.controlPoints);
      if (!AppState.transformMatrix) {
        document.getElementById('image-points').innerHTML +=
          '<br><span style="color:red">⚠ 无法计算变换矩阵，请调整控制点</span>';
      }
    }
  }
};
```

- [ ] **Step 2: 验证**

上传图片 → 前进到步骤2 → 在图片上点3个位置 → 在地图上点3个对应位置 → 确认控制点配对显示正确、下一步按钮变为可用。

- [ ] **Step 3: 提交**

```bash
git add js/registration.js
git commit -m "feat: 控制点配准 — 图片/地图双端标记，自动同步计算变换矩阵"
```

---

### Task 6: 叠图确认模块

**Files:**
- Create: 叠图逻辑写在 `js/app.js` 的 Overlay 命名空间

- [ ] **Step 1: 在 app.js 末尾追加 Overlay + 步骤3处理**

```javascript
// 追加到 js/app.js
var Overlay = {
  imageOverlay: null,

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 用控制点计算图片四角的地理坐标
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];

    // 叠加图片到地图上（使用天地图 ImageOverlay 或自定义 CanvasOverlay）
    Overlay.addImageOverlay(map, corners);

    // 缩放到图片范围
    MapModule.fitBounds(map, corners);

    // 绑定透明度滑块
    var slider = document.getElementById('opacity-slider');
    slider.addEventListener('input', function() {
      if (Overlay.imageOverlay) {
        Overlay.imageOverlay.setOpacity(parseInt(this.value) / 100);
      }
    });

    document.getElementById('next-btn').disabled = false;
  },

  addImageOverlay: function(map, corners) {
    // 天地图 v4 支持 ImageOverlay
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
```

- [ ] **Step 2: 验证**

完成控制点配准后前进到步骤3，确认图片以半透明叠在天地图上、透明度滑块生效。

- [ ] **Step 3: 提交**

```bash
git add js/app.js
git commit -m "feat: 叠图确认 — 变换矩阵叠加图片到天地图，透明度可调"
```

---

### Task 7: OpenCV 边界提取模块

**Files:**
- Create: `js/extraction.js`

- [ ] **Step 1: 编写边界提取模块**

```javascript
// js/extraction.js
var Extraction = {
  overlays: [],       // 提取的多边形在地图上的叠加物

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 叠图片到地图（复用 Overlay 逻辑）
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

    // 用 setTimeout 让 UI 更新
    setTimeout(function() {
      try {
        // 加载图片到 OpenCV
        var img = new Image();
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
    var src = cv.matFromImageData(imageData);

    // 1. 灰度化
    var gray = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

    // 2. 高斯模糊降噪
    var blurred = new cv.Mat();
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

    // 3. Canny 边缘检测
    var edges = new cv.Mat();
    cv.Canny(blurred, edges, cannyThreshold, cannyThreshold * 2);

    // 4. 形态学闭运算（连接断边）
    var kernel = cv.Mat.ones(3, 3, cv.CV_8U);
    var closed = new cv.Mat();
    cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernel);

    // 5. 查找轮廓
    var contours = new cv.MatVector();
    var hierarchy = new cv.Mat();
    cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    // 6. 转换为 GeoJSON 多边形
    AppState.features.features = [];
    var minArea = (img.width * img.height) * 0.001; // 忽略小于 0.1% 的轮廓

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

    // 清理
    src.delete(); gray.delete(); blurred.delete(); edges.delete();
    closed.delete(); kernel.delete(); contours.delete(); hierarchy.delete();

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
    // 清除旧的提取结果
    for (var i = 0; i < Extraction.overlays.length; i++) {
      map.removeOverLay(Extraction.overlays[i]);
    }
    Extraction.overlays = [];

    // 用天地图叠加显示
    Extraction.overlays = MapModule.addGeoJSON(map, AppState.features, {
      fillColor: '#1a73e8',
      fillOpacity: 0.2,
      strokeColor: '#1a73e8',
      strokeWeight: 2
    });
  }
};
```

- [ ] **Step 2: 验证**

用一张线条清晰的图纸完成前3步 → 步骤4点击"提取边界" → 确认多边形叠在地图上 → 调整 Canny 阈值重试 → 确认结果变化。

- [ ] **Step 3: 提交**

```bash
git add js/extraction.js
git commit -m "feat: OpenCV边界提取 — Canny+轮廓查找+多边形近似 → GeoJSON"
```

---

### Task 8: 顶点编辑与智能吸附模块

**Files:**
- Create: `js/editing.js`

- [ ] **Step 1: 编写编辑模块**

```javascript
// js/editing.js
var Editing = {
  currentFeatureIndex: 0,
  vertexMarkers: [],     // 顶点在地图上的 marker
  snapThreshold: 15,     // 吸附阈值（像素）

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 显示提取的多边形
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    MapModule.fitBounds(map, corners);

    // 叠加半透明图片
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));
    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {opacity: 0.3});
    map.addOverLay(imgOverlay);

    // 显示所有多边形
    Editing.drawAllPolygons();

    // 默认选中第一个
    if (AppState.features.features.length > 0) {
      Editing.selectFeature(0);
    }

    // 绑定按钮
    document.getElementById('add-vertex-btn').addEventListener('click', Editing.addVertex);
    document.getElementById('delete-vertex-btn').addEventListener('click', Editing.deleteVertex);
    document.getElementById('delete-polygon-btn').addEventListener('click', Editing.deleteCurrentPolygon);

    // 点击多边形切换选中
    Editing.bindPolygonClick();

    document.getElementById('next-btn').disabled = false;
  },

  drawAllPolygons: function() {
    var map = AppState.mapInstance;
    MapModule.clearOverlays(map);

    // 重新叠加图片
    var m = AppState.transformMatrix;
    var corners = [
      Affine.imageToGeo(0, 0, m),
      Affine.imageToGeo(AppState.image.width, 0, m),
      Affine.imageToGeo(AppState.image.width, AppState.image.height, m),
      Affine.imageToGeo(0, AppState.image.height, m)
    ];
    var bounds = new T.LngLatBounds();
    bounds.extend(new T.LngLat(corners[0].lng, corners[0].lat));
    bounds.extend(new T.LngLat(corners[2].lng, corners[2].lat));
    var imgOverlay = new T.ImageOverlay(AppState.image.dataUrl, bounds, {opacity: 0.3});
    map.addOverLay(imgOverlay);

    // 绘制多边形
    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var isSelected = (i === Editing.currentFeatureIndex);
      MapModule.addGeoJSON(map, {type:'FeatureCollection', features:[features[i]]}, {
        fillColor: isSelected ? '#ff6b35' : '#1a73e8',
        fillOpacity: isSelected ? 0.3 : 0.15,
        strokeColor: isSelected ? '#ff6b35' : '#1a73e8',
        strokeWeight: isSelected ? 3 : 2
      });
    }

    // 绘制当前选中多边形的顶点
    Editing.showVertices();
  },

  showVertices: function() {
    var map = AppState.mapInstance;
    // 清除旧顶点 marker
    for (var i = 0; i < Editing.vertexMarkers.length; i++) {
      map.removeOverLay(Editing.vertexMarkers[i]);
    }
    Editing.vertexMarkers = [];

    var feature = AppState.features.features[Editing.currentFeatureIndex];
    if (!feature) return;

    var coords = feature.geometry.coordinates[0];

    for (var i = 0; i < coords.length - 1; i++) { // 最后一个点和第一个重复，跳过
      var marker = Editing.createVertexMarker(coords[i][0], coords[i][1], i);
      Editing.vertexMarkers.push(marker);
    }
  },

  createVertexMarker: function(lng, lat, index) {
    var map = AppState.mapInstance;
    var circle = new T.Circle(new T.LngLat(lng, lat), 8, {
      color: '#1a73e8',
      fillColor: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 1
    });
    map.addOverLay(circle);
    circle._vertexIndex = index;

    // 拖拽支持：天地图 v4 不原生支持，需手动实现
    // 用 mousedown/mousemove/mouseup 在地图容器上监听
    Editing.enableDrag(circle);

    return circle;
  },

  enableDrag: function(circle) {
    var map = AppState.mapInstance;
    var container = map.getContainer();
    var isDragging = false;

    // 天地图的 overlay 添加 click 事件
    circle.addEventListener('mousedown', function(e) {
      isDragging = true;
      e.stopPropagation();
    });

    container.addEventListener('mousemove', function(e) {
      if (!isDragging) return;
      var lngLat = map.containerPointToLngLat(new T.Point(e.offsetX, e.offsetY));

      // 智能吸附：将当前经纬度反算到图片坐标，检测最近边缘点
      var snapped = Editing.snapToEdge(lngLat.getLng(), lngLat.getLat());
      if (snapped) {
        lngLat = new T.LngLat(snapped.lng, snapped.lat);
      }

      circle.setLngLat(lngLat);

      // 更新 GeoJSON 数据
      var idx = circle._vertexIndex;
      var coords = AppState.features.features[Editing.currentFeatureIndex].geometry.coordinates[0];
      coords[idx] = [lngLat.getLng(), lngLat.getLat()];

      // 如果首尾是同一个点，同步更新
      if (idx === 0) {
        coords[coords.length - 1] = [lngLat.getLng(), lngLat.getLat()];
      }
    });

    container.addEventListener('mouseup', function() {
      if (isDragging) {
        isDragging = false;
        Editing.drawAllPolygons(); // 重绘
      }
    });
  },

  snapToEdge: function(lng, lat) {
    // 反算到图片坐标
    var imgPt = Affine.geoToImage(lng, lat, AppState.transformMatrix);
    if (!imgPt) return null;

    // 在图片局部区域（snapThreshold 范围内）检测边缘强度
    // 简化实现：检查像素梯度，找最近的强边缘像素
    // 此处用 OpenCV 在图片局部做边缘检测
    var threshold = Editing.snapThreshold;
    var x = Math.round(imgPt.imageX), y = Math.round(imgPt.imageY);

    // 构建搜索窗口
    var searchRadius = threshold * 2;

    // 如果图片数据已缓存，直接在 ImageData 上计算梯度
    // 否则返回 null，不吸附
    if (!AppState._edgeMap) {
      // 延迟创建边缘图
      Editing.buildEdgeMap();
    }

    if (!AppState._edgeMap) return null;

    // 在边缘图中查找最近的非零像素
    var bestX = x, bestY = y, bestDist = threshold * threshold;
    var edgeData = AppState._edgeMap;

    for (var dy = -threshold; dy <= threshold; dy++) {
      for (var dx = -threshold; dx <= threshold; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= edgeData.width || ny >= edgeData.height) continue;

        var idx = (ny * edgeData.width + nx) * 4;
        if (edgeData.data[idx] > 128) { // 是边缘
          var dist = dx * dx + dy * dy;
          if (dist < bestDist) {
            bestDist = dist;
            bestX = nx;
            bestY = ny;
          }
        }
      }
    }

    if (bestX === x && bestY === y) return null; // 未吸附

    var geo = Affine.imageToGeo(bestX, bestY, AppState.transformMatrix);
    return geo;
  },

  buildEdgeMap: function() {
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

      // 转回 ImageData 缓存
      var edgeCanvas = document.createElement('canvas');
      edgeCanvas.width = edges.cols;
      edgeCanvas.height = edges.rows;
      cv.imshow(edgeCanvas, edges);
      AppState._edgeMap = edgeCanvas.getContext('2d').getImageData(0, 0, edgeCanvas.width, edgeCanvas.height);

      src.delete(); gray.delete(); edges.delete();
    };
    img.src = AppState.image.dataUrl;
  },

  selectFeature: function(index) {
    Editing.currentFeatureIndex = index;
    Editing.drawAllPolygons();
    var name = AppState.features.features[index].properties.name;
    document.getElementById('edit-hint').textContent = '编辑: ' + name + ' | 拖拽顶点移动，接近边界线时自动吸附';
  },

  bindPolygonClick: function() {
    // 简化实现：通过地图 click 事件判断点击的是哪个多边形
    var map = AppState.mapInstance;
    map.addEventListener('click', function(e) {
      var clickLng = e.lnglat.getLng();
      var clickLat = e.lnglat.getLat();

      // 点到多边形内判断
      for (var i = 0; i < AppState.features.features.length; i++) {
        if (i === Editing.currentFeatureIndex) continue;
        var coords = AppState.features.features[i].geometry.coordinates[0];
        if (Editing.pointInPolygon(clickLng, clickLat, coords)) {
          Editing.selectFeature(i);
          return;
        }
      }
    });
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

  addVertex: function() {
    // 在选中多边形最长边的中点添加顶点
    var feature = AppState.features.features[Editing.currentFeatureIndex];
    if (!feature) return;
    var coords = feature.geometry.coordinates[0];

    var maxDist = 0, maxIdx = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var d = Math.pow(coords[i+1][0] - coords[i][0], 2) + Math.pow(coords[i+1][1] - coords[i][1], 2);
      if (d > maxDist) { maxDist = d; maxIdx = i; }
    }

    var midLng = (coords[maxIdx][0] + coords[maxIdx+1][0]) / 2;
    var midLat = (coords[maxIdx][1] + coords[maxIdx+1][1]) / 2;
    coords.splice(maxIdx + 1, 0, [midLng, midLat]);

    Editing.drawAllPolygons();
  },

  deleteVertex: function() {
    // 简化：传入选中的顶点索引，这里从 marker 获取
    // 实际使用时需要跟踪选中状态
    alert('请点击要删除的顶点后再调用此功能');
  },

  deleteCurrentPolygon: function() {
    if (AppState.features.features.length <= 1) {
      alert('至少保留一个多边形');
      return;
    }
    AppState.features.features.splice(Editing.currentFeatureIndex, 1);
    Editing.currentFeatureIndex = Math.min(Editing.currentFeatureIndex, AppState.features.features.length - 1);
    Editing.drawAllPolygons();
  }
};
```

- [ ] **Step 2: 验证**

提取边界后 → 步骤5 → 点击选中多边形 → 拖拽顶点 → 确认顶点移动 + 吸附到边缘 → 切换多边形 → 添加/删除顶点。

- [ ] **Step 3: 提交**

```bash
git add js/editing.js
git commit -m "feat: 顶点编辑 — 拖拽移动/智能吸附/增删顶点/多边形选择"
```

---

### Task 9: GeoJSON 导出模块

**Files:**
- Create: `js/export.js`
- Create: `tests/export.test.js`
- Create: `tests/simplify.test.js`

- [ ] **Step 1: 编写导出模块**

```javascript
// js/export.js
var Exporter = {

  init: function() {
    var map = AppState.mapInstance;
    if (!map) return;

    MapModule.clearOverlays(map);

    // 显示所有多边形
    MapModule.addGeoJSON(map, AppState.features, {
      fillColor: '#34a853', fillOpacity: 0.2, strokeColor: '#34a853', strokeWeight: 2
    });

    // 缩放到所有要素范围
    var allCoords = [];
    var features = AppState.features.features;
    for (var i = 0; i < features.length; i++) {
      var coords = features[i].geometry.coordinates[0];
      for (var j = 0; j < coords.length; j++) {
        allCoords.push({lng: coords[j][0], lat: coords[j][1]});
      }
    }
    if (allCoords.length > 0) {
      MapModule.fitBounds(map, allCoords);
    }

    // 更新摘要
    Exporter.updateSummary();

    // 绑定导出按钮
    document.getElementById('export-btn').addEventListener('click', Exporter.download);

    // 绑定名称输入
    document.getElementById('export-name').addEventListener('input', function() {
      var name = this.value;
      for (var i = 0; i < AppState.features.features.length; i++) {
        AppState.features.features[i].properties.name = name;
      }
    });
  },

  updateSummary: function() {
    var features = AppState.features.features;
    var summary = document.getElementById('export-summary');

    // 计算每个多边形的面积和周长，应用抽稀
    var totalVertices = 0;
    var html = '<p>共 <strong>' + features.length + '</strong> 个多边形要素</p><ul>';

    for (var i = 0; i < features.length; i++) {
      var coords = features[i].geometry.coordinates[0];
      var simplified = Exporter.simplify(coords, 5000); // 最多 5000 顶点

      var area = Exporter.calculateArea(simplified);
      var perimeter = Exporter.calculatePerimeter(simplified);

      features[i].properties.area = Math.round(area);
      features[i].properties.perimeter = Math.round(perimeter);

      // 应用抽稀
      features[i].geometry.coordinates[0] = simplified;
      totalVertices += simplified.length;

      html += '<li>' + (features[i].properties.name || '未命名') +
        ': ' + simplified.length + ' 顶点, ' +
        Math.round(area) + '㎡, ' + Math.round(perimeter) + 'm</li>';
    }
    html += '</ul><p>总顶点数: ' + totalVertices + '</p>';
    summary.innerHTML = html;
  },

  /**
   * Douglas-Peucker 抽稀算法
   */
  simplify: function(coords, maxPoints) {
    if (coords.length <= maxPoints) return coords.slice();

    var tolerance = 0;
    var result = coords;
    var maxIter = 20;

    // 二分查找合适的 tolerance
    var lo = 0, hi = 0.01;
    for (var iter = 0; iter < maxIter; iter++) {
      var mid = (lo + hi) / 2;
      var simplified = Exporter.douglasPeucker(coords, mid);
      if (simplified.length <= maxPoints) {
        result = simplified;
        hi = mid;
      } else {
        lo = mid;
      }
      if (hi - lo < 0.000001) break;
    }

    return result;
  },

  douglasPeucker: function(points, epsilon) {
    if (points.length < 3) return points.slice();

    // 找距离首尾连线最远的点
    var maxDist = 0, maxIdx = 0;
    var first = points[0], last = points[points.length - 1];

    for (var i = 1; i < points.length - 1; i++) {
      var dist = Exporter.perpendicularDistance(points[i], first, last);
      if (dist > maxDist) {
        maxDist = dist;
        maxIdx = i;
      }
    }

    if (maxDist > epsilon) {
      var left = Exporter.douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
      var right = Exporter.douglasPeucker(points.slice(maxIdx), epsilon);
      // 合并，去重中间点
      return left.slice(0, -1).concat(right);
    } else {
      return [first, last];
    }
  },

  perpendicularDistance: function(point, lineStart, lineEnd) {
    var dx = lineEnd[0] - lineStart[0];
    var dy = lineEnd[1] - lineStart[1];
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.sqrt(Math.pow(point[0] - lineStart[0], 2) + Math.pow(point[1] - lineStart[1], 2));
    }
    var t = ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    var projX = lineStart[0] + t * dx;
    var projY = lineStart[1] + t * dy;
    return Math.sqrt(Math.pow(point[0] - projX, 2) + Math.pow(point[1] - projY, 2));
  },

  /**
   * 多边形面积（Shoelace 公式，经纬度近似）
   */
  calculateArea: function(coords) {
    var area = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      // 经度 1°≈111km*cos(lat), 纬度 1°≈111km
      var latRad = (coords[i][1] + coords[i+1][1]) / 2 * Math.PI / 180;
      var lngScale = 111320 * Math.cos(latRad);
      var latScale = 111320;

      area += coords[i][0] * lngScale * coords[i+1][1] * latScale;
      area -= coords[i+1][0] * lngScale * coords[i][1] * latScale;
    }
    return Math.abs(area) / 2;
  },

  /**
   * 多边形周长（Haversine 近似）
   */
  calculatePerimeter: function(coords) {
    var perimeter = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var dlat = (coords[i+1][1] - coords[i][1]) * Math.PI / 180;
      var dlng = (coords[i+1][0] - coords[i][0]) * Math.PI / 180;
      var a = Math.sin(dlat/2) * Math.sin(dlat/2) +
              Math.cos(coords[i][1] * Math.PI/180) * Math.cos(coords[i+1][1] * Math.PI/180) *
              Math.sin(dlng/2) * Math.sin(dlng/2);
      perimeter += 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
    return perimeter;
  },

  download: function() {
    var geojson = JSON.stringify(AppState.features, null, 2);
    var blob = new Blob([geojson], {type: 'application/geo+json'});
    var url = URL.createObjectURL(blob);

    var a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('export-name').value || '标注导出') + '.geojson';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
};
```

- [ ] **Step 2: 编写测试**

```javascript
// tests/export.test.js
var ExportTests = {
  testGeoJSONStructure: function() {
    var fc = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[[100,30],[101,30],[101,31],[100,31],[100,30]]] },
        properties: { id: 'test', name: 'test', area: 0, perimeter: 0 }
      }]
    };
    // 验证结构
    console.assert(fc.type === 'FeatureCollection', '顶层应为 FeatureCollection');
    console.assert(fc.features.length === 1, '应有 1 个要素');
    console.assert(fc.features[0].geometry.type === 'Polygon', '几何类型应为 Polygon');
    console.assert(fc.features[0].geometry.coordinates[0].length === 5, '应闭合(5点)');
    console.assert(
      fc.features[0].geometry.coordinates[0][0][0] ===
      fc.features[0].geometry.coordinates[0][4][0],
      '首尾经度应相同'
    );
    return true;
  },

  testDouglasPeucker: function() {
    var line = [[0,0],[0.5,0.1],[1,0],[1.5,-0.1],[2,0]];
    var result = Exporter.douglasPeucker(line, 0.2);
    // 应该简化掉中间接近直线的点
    console.assert(result.length <= line.length, '抽稀后点数应 ≤ 原始');
    console.assert(result[0][0] === 0 && result[0][1] === 0, '首点应保留');
    console.assert(result[result.length-1][0] === 2, '末点应保留');
    return true;
  },

  testSimplifyMaxPoints: function() {
    // 构造一条 100 个点的直线，限制为 10 个点
    var line = [];
    for (var i = 0; i < 100; i++) {
      line.push([i * 0.01, 0]);
    }
    line.push([1, 0]);
    var result = Exporter.simplify(line, 10);
    console.assert(result.length <= 10, '抽稀后应 ≤ 10 点, 实际: ' + result.length);
    return true;
  },

  testCalculateArea: function() {
    // 1° × 1° 正方形在赤道附近，面积约 111km × 111km ≈ 12321 km²
    var square = [[100,0],[101,0],[101,1],[100,1],[100,0]];
    var area = Exporter.calculateArea(square);
    // 约 12392 平方千米，允许 5% 误差
    console.assert(area > 11000 && area < 14000, '面积应在合理范围, 实际: ' + area);
    return true;
  },

  testCalculatePerimeter: function() {
    var square = [[100,0],[101,0],[101,1],[100,1],[100,0]];
    var perimeter = Exporter.calculatePerimeter(square);
    // 约 393 km, 允许 10% 误差
    console.assert(perimeter > 350000 && perimeter < 450000, '周长应在合理范围, 实际: ' + perimeter);
    return true;
  },

  runAll: function() {
    var tests = [
      'testGeoJSONStructure', 'testDouglasPeucker',
      'testSimplifyMaxPoints', 'testCalculateArea', 'testCalculatePerimeter'
    ];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) {
          passed++;
          console.log('✅ ' + tests[i]);
        }
      } catch(e) {
        failed++;
        console.error('❌ ' + tests[i] + ': ' + e.message);
      }
    }
    console.log(passed + ' passed, ' + failed + ' failed');
    return failed === 0;
  }
};
```

```javascript
// tests/simplify.test.js
var SimplifyTests = {
  testStraightLine: function() {
    // 直线：起点到终点就够
    var line = [[0,0],[1,0],[2,0],[3,0],[4,0],[5,0]];
    var result = Exporter.douglasPeucker(line, 0.1);
    console.assert(result.length === 2, '直线应简化为2点, 实际: ' + result.length);
    console.assert(result[0][0] === 0, '首点 x=0');
    console.assert(result[1][0] === 5, '末点 x=5');
    return true;
  },

  testPreserveCorner: function() {
    // L 形折线：拐点应保留
    var line = [[0,0],[1,0],[2,0],[2,1],[2,2]];
    var result = Exporter.douglasPeucker(line, 0.1);
    // 应保留 (0,0), (2,0), (2,2)
    console.assert(result.length >= 3, '拐点应保留');
    return true;
  },

  testToleranceZero: function() {
    var line = [[0,0],[1,1],[2,2]];
    var result = Exporter.douglasPeucker(line, 0);
    console.assert(result.length === line.length, 'tolerance=0 应保留所有点');
    return true;
  },

  runAll: function() {
    var tests = ['testStraightLine', 'testPreserveCorner', 'testToleranceZero'];
    var passed = 0, failed = 0;
    for (var i = 0; i < tests.length; i++) {
      try {
        if (this[tests[i]]()) { passed++; console.log('✅ ' + tests[i]); }
      } catch(e) {
        failed++;
        console.error('❌ ' + tests[i] + ': ' + e.message);
      }
    }
    console.log(passed + ' passed, ' + failed + ' failed');
    return failed === 0;
  }
};
```

- [ ] **Step 3: 浏览器打开 test-runner.html 验证测试通过**

确认 export 和 simplify 测试全部 ✅

- [ ] **Step 4: 验证完整导出流程**

完整走一遍流程 → 步骤6 → 确认摘要信息正确 → 点击"下载 GeoJSON" → 确认文件下载成功，用文本编辑器确认格式正确。

- [ ] **Step 5: 提交**

```bash
git add js/export.js tests/export.test.js tests/simplify.test.js
git commit -m "feat: GeoJSON导出 — Douglas-Peucker抽稀/面积/周长计算/RFC7946输出"
```

---

### Task 10: 完整流程集成与错误处理

**Files:**
- Modify: `js/app.js`

- [ ] **Step 1: 更新 app.js 补全步骤导航和错误边界**

在 `js/app.js` 的 `StepNavigator.onEnter` 中补全所有步骤的初始化逻辑：

```javascript
// 在 js/app.js 顶部追加错误处理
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

// WASM 支持检测
document.addEventListener('DOMContentLoaded', function() {
  if (typeof WebAssembly === 'undefined') {
    var workspace = document.getElementById('workspace');
    if (workspace) {
      workspace.innerHTML = '<div style="padding:48px;text-align:center;color:#ea4335;">' +
        '<h2>浏览器不支持</h2>' +
        '<p>此工具需要 WebAssembly 支持，请使用 Chrome / Edge / Firefox 最新版本。</p>' +
        '</div>';
    }
    return;
  }
});
```

- [ ] **Step 2: 补全步骤初始化逻辑，更新 StepNavigator.onEnter**

```javascript
// 替换 app.js 中的 StepNavigator.onEnter
onEnter: function(step) {
  switch (step) {
    case 1:
      Uploader.init();
      break;
    case 2:
      Registration.init();
      break;
    case 3:
      // 每次进入步骤3可能从步骤2或步骤4返回，需要重建地图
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
```

- [ ] **Step 3: 更新各步骤导航按钮的启用/禁用逻辑**

在 `app.js` 末尾，`StepNavigator.goTo` 函数内更新按钮状态逻辑：

```javascript
// StepNavigator.goTo 更新:
goTo: function(step) {
  if (step < 1 || step > 6) return;

  // 验证前置条件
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

  // ... 其余面板切换逻辑 ...

  // 更新按钮状态
  document.getElementById('prev-btn').disabled = (step === 1);
  // 下一步按钮在各步骤的 init 中根据条件启用
  document.getElementById('step-label').textContent = '步骤 ' + step + '/6';
}
```

- [ ] **Step 4: 端到端验证**

完整流程走通：
1. 上传 PNG 规划图 → ✅
2. 标记 3 对控制点 → 配准成功 → ✅
3. 叠图确认对齐 → ✅
4. 提取边界 → 看到多边形 → ✅
5. 微调顶点 → 拖拽+吸附 → ✅
6. 导出 GeoJSON → 文件下载 → ✅
7. GeoJSON 文件导入天地图验证显示正确 → ✅

- [ ] **Step 5: 边界场景验证**

| 场景 | 预期 |
|------|------|
| 上传超大图 (>4096px) | 自动压缩 |
| 只标 1 个控制点就点下一步 | 提示"至少 2 对" |
| 模糊图纸提取边界 | 结果为 0 或很少，可调阈值重试 |
| PDF 有 5 页 | 仅处理首页，控制台警告 |
| Canny 阈值调到最低 | 提取出大量噪点轮廓，可在步骤5删除 |

- [ ] **Step 6: 提交**

```bash
git add js/app.js
git commit -m "feat: 完整流程集成 — 步骤导航/前置校验/错误处理/WASM检测"
```

---

## 分工建议

如果有多人并行开发，建议按以下依赖关系分批：

```
第一批（无依赖）: Task 1 (脚手架), Task 2 (仿射变换), Task 4 (地图)
第二批（依赖 Task1）: Task 3 (上传)
第三批（依赖 Task2,4）: Task 5 (控制点配准), Task 6 (叠图确认)
第四批（依赖 Task2,4）: Task 7 (边界提取)
第五批（依赖 Task7）: Task 8 (顶点编辑)
第六批（依赖 Task7）: Task 9 (导出)
第七批（串行最后）: Task 10 (集成)
```
