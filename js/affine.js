// js/affine.js
"use strict";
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
   * 2对控制点：采用相似变换（4参数 + 保持角度）:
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
   */
  _computeLeastSquares: function(points) {
    var n = points.length;

    // 构建法方程 A^T * A * x = A^T * b，用闭式累加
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
