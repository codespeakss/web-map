// main.js — 渲染全国热力图并提供数据导入功能
(async function(){
  const chartDiv = document.getElementById('chart');
  const chart = echarts.init(chartDiv);
  // store loaded China geo for name-mapping
  let chinaGeo = null;

  // 先尝试加载中国 GeoJSON 并注册为地图（避免使用不存在的 china.js CDN 路径）
  // 使用一个稳定的 GeoJSON 源（阿里云公共 Geo 数据）。如果需要离线使用，可把文件下载到 static/map/china.json 并修改路径。
  try {
    const geoRes = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json');
    if (!geoRes.ok) throw new Error('HTTP ' + geoRes.status);
    const geoJson = await geoRes.json();
  echarts.registerMap('china', geoJson);
  chinaGeo = geoJson;
  console.log('已加载并注册中国地图 GeoJSON');
  } catch (err) {
    console.error('无法加载中国地图 GeoJSON，地图可能无法正确显示：', err);
    // 让用户在侧边栏看到提示（如果页面有 textarea，就添加提示文本）。
    const ta = document.getElementById('data');
    if (ta && !ta.value.includes('<!-- map-load-error -->')) {
      ta.value = '<!-- map-load-error --> 无法加载中国地图 GeoJSON，地图可能无法显示。请检查网络或将 GeoJSON 保存为 static/map/china.json 并修改 main.js 来使用本地文件。\n\n' + (ta.value || '');
    }
  }

  // 基本 option 模板
  function makeOption(data) {
    return {
      tooltip: {
        trigger: 'item',
        formatter: function(params) {
          // params.value may be undefined if region has no data
          const val = (params && (params.value || params.data && params.data.value) );
          return params.name + '<br/>访问量：' + (typeof val === 'number' ? val : '无数据');
        }
      },
      visualMap: {
        min: 0,
        max: Math.max(...data.map(d => d.value)) || 100,
        left: 'right',
        top: 'bottom',
        text: ['高','低'],
        calculable: true,
        inRange: {
          color: ['#e0f3f8','#91bfdb','#4575b4','#d73027']
        }
      },
      series: [
        {
          name: '访问量',
          type: 'map',
          map: 'china',
          roam: true,
          emphasis: { label: { show: true } },
          data: data
        }
      ]
    };
  }

  // Normalize Chinese province names by removing common suffixes/words and spaces
  function normalizeName(name) {
    if (!name) return '';
    return name.replace(/\s+/g, '')
               .replace(/省|市|自治区|特别行政区|维吾尔族自治区|回族自治区|壮族自治区|地区|盟|自治州|自治县/g, '')
               .replace(/（.*?）|\(.*?\)/g, '');
  }

  // Build a map from normalized geo feature name -> canonical geo name
  function buildGeoNameMap() {
    const map = new Map();
    if (!chinaGeo || !chinaGeo.features) return map;
    for (const f of chinaGeo.features) {
      const props = f.properties || {};
      // common property keys that may hold the display name
      const gname = props.name || props.N || props.fullname || props.NAME || props.cityname || props.shortName;
      if (!gname) continue;
      const nk = normalizeName(String(gname));
      if (!map.has(nk)) map.set(nk, String(gname));
    }
    return map;
  }

  // Map incoming data items to the canonical geo region names when possible
  function mapDataToGeo(data) {
    if (!Array.isArray(data) || !chinaGeo) return data;
    const geoMap = buildGeoNameMap();
    const out = [];
    for (const item of data) {
      const name = String(item.name || '');
      const val = Number(item.value) || 0;
      const nk = normalizeName(name);
      let matchedName = null;
      if (geoMap.has(nk)) matchedName = geoMap.get(nk);
      else {
        // try fuzzy match: find any geo key that contains nk or vice versa
        for (const [k, v] of geoMap.entries()) {
          if (!k || !nk) continue;
          if (k.indexOf(nk) !== -1 || nk.indexOf(k) !== -1) { matchedName = v; break; }
        }
      }
      out.push({ name: matchedName || name, value: val });
    }
    return out;
  }

  async function loadSample() {
    try {
      const res = await fetch('data/sample-data.json');
      const data = await res.json();
      updateChart(data);
      document.getElementById('data').value = JSON.stringify(data, null, 2);
    } catch (err) {
      console.error('加载示例数据失败', err);
    }
  }

  function updateChart(data) {
    // map incoming data to geo feature names to ensure values are bound correctly
    const mapped = mapDataToGeo(data);
    const option = makeOption(mapped);
    chart.setOption(option, { notMerge: true });
  }

  // 解析 CSV: 支持 header 或无 header，第一列 province，第二列 value
  function parseCSV(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l);
    const rows = lines.map(line => line.split(/,|\t/).map(s => s.trim()));
    // If first row looks like header (contains non-number in second col), skip it
    if (rows.length === 0) return [];
    let start = 0;
    if (rows[0].length >= 2 && isNaN(parseFloat(rows[0][1]))) start = 1;
    const out = [];
    for (let i = start; i < rows.length; i++) {
      const r = rows[i];
      if (r.length < 2) continue;
      const name = r[0];
      const value = parseFloat(r[1]) || 0;
      out.push({ name, value });
    }
    return out;
  }

  function tryParseInput(text) {
    text = text.trim();
    if (!text) return null;
    // Try JSON first
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map(item => ({ name: item.name, value: Number(item.value) || 0 }));
    } catch (err) {
      // not JSON
    }
    // Try CSV
    const csv = parseCSV(text);
    if (csv.length) return csv;
    return null;
  }

  // File upload handling
  document.getElementById('file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result;
      const data = tryParseInput(text);
      if (!data) {
        alert('无法解析上传的文件，请使用 CSV (province,value) 或 JSON 数组格式');
        return;
      }
      document.getElementById('data').value = JSON.stringify(data, null, 2);
      updateChart(data);
    };
    reader.readAsText(f, 'utf-8');
  });

  document.getElementById('btnUpdate').addEventListener('click', () => {
    const raw = document.getElementById('data').value;
    const data = tryParseInput(raw);
    if (!data) {
      alert('数据解析失败。请确认为 JSON 数组或 CSV (province,value) 格式。');
      return;
    }
    updateChart(data);
  });

  document.getElementById('btnSample').addEventListener('click', () => loadSample());

  // 响应式
  window.addEventListener('resize', () => chart.resize());

  // 首次加载示例
  loadSample();
})();
