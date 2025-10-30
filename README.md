# 全国访问量热力图（静态示例）

这是一个最小静态示例，用于在浏览器中展示中国各省份的访问量热力图。

文件说明：
- `index.html`：主页面，包含图表容器和侧边栏的数据输入控件。
- `static/js/main.js`：前端逻辑，使用 ECharts 渲染地图并支持 JSON/CSV 数据导入。
- `data/sample-data.json`：示例数据（省份-数值数组）。

如何查看：
1. 推荐方式：在项目根目录运行一个静态服务器（例如 Python）：

```bash
# 在 macOS / zsh 中运行
python3 -m http.server 8000
# 然后在浏览器打开 http://localhost:8000/
```

2. 或直接在浏览器中打开 `index.html`（某些浏览器对本地 fetch 有跨域限制，推荐第一种）。

数据格式：
- JSON：数组，形如 [{"name":"北京","value":120}, {"name":"广东","value":320}, ...]
- CSV：两列 province,value （首行可为 header），示例：

province,value
北京,120
广东,320

支持的功能：
- 加载示例数据
- 粘贴 JSON 或 CSV 文本并更新图表
- 上传 CSV 文件并更新图表

扩展建议：
- 将数据从后端 API 拉取并自动刷新
- 增加按城市或区县的下钻（需要更细粒度的地图）
- 增加时间维度以做时序热力图

LICENSE: 仅供演示使用。# web-map
