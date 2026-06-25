// js/upload.js
"use strict";

var Uploader = {
  MAX_EDGE: 4096,

  init: function() {
    var zone = document.getElementById('upload-zone');
    var input = document.getElementById('file-input');
    if (!zone || !input) return; // 防御：DOM 元素不存在时跳过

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
      img.onerror = function() {
        alert('图片加载失败，请检查文件是否损坏');
      };
      img.src = e.target.result;
    };
    reader.onerror = function() {
      alert('文件读取失败，请重试');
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
    var uploadZone = document.getElementById('upload-zone');
    var previewPanel = document.getElementById('preview-panel');
    var previewInfo = document.getElementById('preview-info');
    var nextBtn = document.getElementById('next-btn');

    // 防御：异步加载过程中 DOM 元素可能因页面状态变化而不存在
    if (!canvas || !uploadZone || !previewPanel) return;

    var img = new Image();
    img.onload = function() {
      canvas.width = AppState.image.width;
      canvas.height = AppState.image.height;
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

    if (previewInfo) {
      previewInfo.textContent = '分辨率: ' + AppState.image.width + '×' + AppState.image.height;
    }
    uploadZone.classList.add('hidden');
    previewPanel.classList.remove('hidden');

    if (nextBtn) {
      nextBtn.disabled = false;
    }
  }
};
