# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

纯前端浏览器端地图标注辅助工具：上传扫描图纸 → 天地图配准 → OpenCV 提取边界 → 微调 → 导出 GeoJSON。

## 启动与开发

```bash
# 启动开发服务器（无构建工具，纯静态文件）
python3 -m http.server 8080 --directory /Users/tarn/work/map-target
# 浏览器打开 http://localhost:8080

# 运行测试（浏览器端）
open http://localhost:8080/tests/test-runner.html
```

无需 `npm install`、构建或打包。脚本通过 CDN 加载依赖（天地图、OpenCV.js、pdf.js）。打开即用。

## 架构

### 模块加载顺序（index.html 中定义，顺序不可变）

```
affine.js → upload.js → map.js → registration.js → extraction.js → editing.js → export.js → app.js
```

每个模块是一个全局命名空间对象（`var ModuleName = {...}`），app.js 是唯一的消费者，负责编排所有模块。

### 核心数据流

```
AppState (js/app.js)
  ├── image: { file, dataUrl, width, height }
  ├── controlPoints: [{imageX, imageY, lng, lat}, ...]
  ├── transformMatrix: [a,b,c,d,e,f] | null   ← Affine.computeMatrix() 计算
  ├── features: GeoJSON FeatureCollection       ← Extraction 填充，Editing 修改，Exporter 输出
  └── _edgeMap: ImageData                       ← Editing.buildEdgeMap() 缓存用于吸附
```

- `Affine` 是纯函数模块，无副作用
- `MapModule` 封装天地图 JS API v4，每次进入步骤 3-6 时重新创建地图实例
- `Registration` 持有自己的 `regMap` 实例（独立于 AppState.mapInstance）

### 6 步向导流程

`StepNavigator.goTo(step)` 控制面板切换，通过前置条件校验阻止跳步。`onEnter(step)` 在各步骤初始化时负责地图生命周期（destroy → create）。各步骤模块自行管理 `next-btn` 的启用/禁用。

### 坐标系

- 图片坐标：像素 (0,0 左上)
- 地图坐标：WGS84 经纬度
- 变换：`Affine.imageToGeo()` / `Affine.geoToImage()` 使用仿射矩阵（2 点→相似变换，3+ 点→最小二乘 6 参数）

### 关键外部 API 注意事项

- **天地图**：`T.ImageOverlay` 用于图片叠层，`T.Polygon` 用于多边形，`T.Circle` 用于顶点标记。`index.html` 中的 key 占位符需替换为实际 key。
- **OpenCV.js**：通过 WASM 加载，需检测 `typeof WebAssembly`。所有 `cv.Mat`/`cv.MatVector` 必须手动 `.delete()`。
- **pdf.js**：仅处理首页，`pdfjsLib` 全局可用。

### 模块间接口

- `MapModule.addGeoJSON(map, featureCollection, style?)` — 纯叠加，不修改 features
- `Affine.computeMatrix(points)` — 返回 `[a,b,c,d,e,f]`，失败返回 `null`
- `Exporter.simplify(coords, maxPoints)` — Douglas-Peucker + 二分查找 epsilon
- 需要上传完成才能获取的 Markdown 级内容需与天地图 key 占位符一样显式替换
