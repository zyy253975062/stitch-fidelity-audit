# Stitch 验收任务清单

把已经取得证据的单个屏幕登记为 JSON。文件路径以清单所在目录为基准。若清单用本地 `implementation` 导航，页面依赖文件应在相对位置可用。也可以传已经启动的指定应用地址。

| 字段 | 内容 |
| --- | --- |
| `schemaVersion` | `1` |
| `projectId`, `screenId`, `title`, `version` | 指定项目和屏幕 ID、名称、已确认的版本描述。没有独立修订号时记录时间和文件散列 |
| `designSize` | MCP 给出的设计框宽高对象。未知可省略 |
| `source.html`, `source.capturedAt`, `source.sha256` | MCP 原始 HTML 路径、取得原件的时间、可选固定散列 |
| `reference.kind`, `reference.dpr` | `stitch-export` 或 `stitch-live`，以及实际截图的逻辑像素比例。参考图缺失时可省略对象 |
| `reference.first`, `reference.full`, `reference.note` | 首屏、全页原件路径及取证说明。PNG 或 JPEG 保持原编码 |
| `viewport.width`, `viewport.height` | Playwright 的逻辑视口。已知设计框高度与设备首屏高度不同，分别记录 |
| `proofDpr`, `tolerance` | 可选。默认运行图 DPR 为 `3`，像素差异容差为 `8` |
| `implementation`, `route` | 可选。`implementation` 填实现文件路径或已启动应用的完整 URL。`route` 是报告中的路由备注 |
| `notes.export`, `notes.assets`, `notes.pending` | 可选。记录导出缺口、素材问题及待确认事项的字符串数组 |

`checks` 可加入下列规则。选择器使用浏览器原生 CSS，统计与文案只从渲染可见的节点读取。

- `counts` 中的对象写 `label`、`selector` 和 `expected`。
- `text` 中的对象写 `label`、`selector` 和 `contains`。
- `orders` 中的对象写 `label`、`selector` 和按顺序排列的 `expected` 字符串数组。
- `css` 中的对象写 `label`、`selector`、`property` 和 `expected`，用于验证计算样式确实生效。
- `fonts` 写要实际加载的网页字体族名称数组。使用系统字体的页面可省略。
- `scrollRequired` 为 `true` 时验收纵向滚动。`bottomActions` 的对象写 `label`、`selector` 和 `text`，滚动至底后验证按钮在视口内且中心可点到。

## 最小清单示例

填入链接对应的实际 ID、屏幕与版本信息、原件文件名和本轮 CSS 视口尺寸，再保存为 JSON。示例中的视口尺寸只作格式演示。

```json
{
  "schemaVersion": 1,
  "projectId": "替换为实际项目 ID",
  "screenId": "替换为实际屏幕 ID",
  "title": "替换为屏幕名称",
  "version": "替换为指定修订或抓取时间",
  "source": { "html": "original.html" },
  "viewport": { "width": 1440, "height": 900 }
}
```

拿到对照图后按实际覆盖范围填写 `reference.first` 或 `reference.full`。只有首屏图时只填 `first`。`reference.dpr` 依据实际像素宽度与同范围 CSS 宽度填写，两张对照图应使用同一 DPR。`source.html`、参考图片和本地应用相对路径均以这份 JSON 所在目录为起点。

退出码 `0` 表示本轮执行的检查无失败，未提供的证据仍按报告中的「未验证」处理。`2` 表示报告已写出且含运行、断言或图像比较失败。`1` 表示输入或环境预检失败。工具拒绝覆盖既有输出目录，复跑时请给出新目录。
