# 地图AI辅助标注工具

纯前端浏览器端地图标注辅助工具：上传扫描图纸 → 天地图配准 → OpenCV 提取边界 → 微调 → 导出 GeoJSON。

## 快速开始

```bash
# 启动开发服务器
python3 -m http.server 8080 --directory /Users/tarn/work/map-target
# 浏览器打开 http://localhost:8080
```

无需安装、构建或打包，打开即用。

## 功能

1. **上传图片** — 支持 PNG / JPG / PDF，拖拽或选择文件
2. **控制点配准** — 在图片和地图上标记 2-3 对同名点，自动计算变换矩阵
3. **叠图确认** — 图片半透明叠加到天地图底图上，可调透明度
4. **提取边界** — 自动模式：OpenCV 颜色检测 + 轮廓提取；手动模式：点击描边
5. **微调修正** — Leaflet.draw 原生编辑，拖拽顶点、增删顶点
6. **导出 GeoJSON** — Douglas-Peucker 抽稀，RFC 7946 格式，直接下载

## 技术栈

- **地图**: Leaflet + 天地图瓦片 (ChineseTmsProviders)
- **编辑**: Leaflet.draw
- **图像处理**: OpenCV.js (WASM)
- **PDF**: pdf.js (CDN)
- **无后端、无数据库、无外部 API 依赖**

## 文件结构

```
map-target/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── app.js          # 主控制器、状态管理、步骤导航
│   ├── affine.js       # 仿射变换矩阵计算
│   ├── upload.js       # 文件上传、PDF 渲染
│   ├── map.js          # Leaflet 封装
│   ├── registration.js # 控制点配准
│   ├── extraction.js   # OpenCV 边界提取
│   ├── editing.js      # Leaflet.draw 编辑
│   └── export.js       # GeoJSON 导出
└── lib/
    └── leaflet.ChineseTmsProviders.js
```
