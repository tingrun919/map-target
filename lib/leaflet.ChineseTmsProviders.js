L.TileLayer.ChinaProvider = L.TileLayer.extend({
  initialize: function(type, options) {
    // (type, Object)
    var providers = L.TileLayer.ChinaProvider.providers;

    var parts = type.split(".");

    var providerName = parts[0];
    var mapName = parts[1];
    var mapType = parts[2];

    var url = providers[providerName][mapName][mapType];
    options.subdomains = providers[providerName].Subdomains;

    L.TileLayer.prototype.initialize.call(this, url, options);
  },
});

L.TileLayer.ChinaProvider.providers = {
  TianDiTu: {
    Normal: {
      Map: "http://t{s}.tianditu.gov.cn/DataServer?T=vec_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
      Annotion: "http://t{s}.tianditu.gov.cn/DataServer?T=cva_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
    },
    ZJSatellite: {
      Map:'https://ditu.zjzwfw.gov.cn/services/wmts/imgmap/default/oss?token=2dbcc27a-0b32-4130-93d0-00354d89271c&service=WMTS&request=GetTile&version=1.0.0&layer=imgmap&style=default&tilematrixSet=esritilematirx&format=image%2Fjpgpng&height=256&width=256&tileSize=256&fullExtent=%5Bobject%20Object%5D&tilematrix={z}&tilerow={y}&tilecol={x}',
    },
    // sd map begin
    SdSatellite: {
      Map: "http://service{s}.sdmap.gov.cn/tileservice/sdrasterpubmap?tk=b7d46b8ae1d126d915a0f875e8dacf29&layer=SDRasterPubMap&style=default&tilematrixset=default028mm&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}",
    },
    // sd map end
    Satellite: {
      Map: "http://t{s}.tianditu.gov.cn/DataServer?T=img_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
      Annotion: "http://t{s}.tianditu.gov.cn/DataServer?T=cia_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
    },
    Terrain: {
      Map: "http://t{s}.tianditu.gov.cn/DataServer?T=ter_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
      Annotion: "http://t{s}.tianditu.gov.cn/DataServer?T=cta_w&X={x}&Y={y}&L={z}&tk=eadf70cdd90a07333e2673150b60dd66",
    },
    Subdomains: ["0", "1", "2"],
  },

  GaoDe: {
    Normal: {
      Map:
        "http://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}",
    },
    Satellite: {
      Map:
        "http://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}",
      Annotion:
        "http://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}",
    },
    Subdomains: ["1", "2", "3", "4"],
  },

  Google: {
    Normal: {
      Map: "http://mt{s}.google.cn/vt/lyrs=m&hl=zh-CN&gl=cn&x={x}&y={y}&z={z}",
    },
    Satellite: {
      Map: "http://mt{s}.google.cn/vt/lyrs=s&hl=zh-CN&gl=cn&x={x}&y={y}&z={z}",
      Annotion: "//mt{s}.google.cn/maps/vt?lyrs=y@189&gl=cn&x={x}&y={y}&z={z}",
    },
    Subdomains: ["1", "2", "3"],
  },

  Geoq: {
    Normal: {
      Map:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineCommunity/MapServer/tile/{z}/{y}/{x}",
      Color:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineStreetColor/MapServer/tile/{z}/{y}/{x}",
      PurplishBlue:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineStreetPurplishBlue/MapServer/tile/{z}/{y}/{x}",
      Gray:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineStreetGray/MapServer/tile/{z}/{y}/{x}",
      Warm:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineStreetWarm/MapServer/tile/{z}/{y}/{x}",
      Cold:
        "http://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineStreetCold/MapServer/tile/{z}/{y}/{x}",
    },
    Subdomains: [],
  },
};

L.tileLayer.chinaProvider = function(type, options) {
  return new L.TileLayer.ChinaProvider(type, options);
};
