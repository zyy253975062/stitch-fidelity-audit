# Stitch → Codex 高保真工作流

**入口是在 Codex 发一条 Stitch 屏幕链接。终点是在 Codex 看清该屏的高保真运行图，并知道有哪些差异。** 同一套工具也能核对已经存在且已授权检查的前端实现。

## 一条链接走完的流程

1. **检查连接。** Codex 先尝试通过 Stitch MCP 读指定屏幕。未连接时，提醒配置服务器。已连接但读不到项目时，提醒检查登录或项目读取权限。完成后沿用刚才发的链接。
2. **取原件。** 锁定屏幕和版本，保存 Stitch HTML/CSS、可取得的图片及对照图。只有多屏项目链接时先确定屏幕。没有原始截图时明确标记同屏在线抓图，或者标记未验证。
3. **运行并验收。** 在独立页面按固定视口加载字体、图标和图片，生成 3 倍高清运行图。能核实的加载、取景问题修正后复跑；原件始终留存。内容断言核对文案、顺序、区块、按钮等，像素对比给出差异图和一致率。
4. **回到 Codex 复核。** 打开 `review.html`，在还原度旁点「查看高清图」。默认适应宽度，想看细节可切原始尺寸。`report.md` 保留改动、未验证项和复跑命令。遇到设计图和代码不一致时由你选依据；视觉与内容经确认后再保存基准。开发前端需另行授权。

[完整交付规则](references/delivery-rules.md)贯穿这四步。

## 第一次使用

1. **下载并打开工作区。** 在公开的 GitHub 仓库选 `Code` → `Download ZIP`，也可以用 Git 克隆。下载无需 GitHub 账号。解压后，在 Codex 打开包含 `README.md`、`AGENTS.md` 和 `package.json` 的文件夹。使用分享压缩包时也打开这一层。
2. **准备本机环境。** 需要 Node.js 20+、npm 和 Google Chrome。第一次运行时，Codex 可以在这个文件夹里执行 `npm ci` 安装锁定的 Playwright 依赖。
3. **直接发链接。** Codex 会先检查 Stitch MCP。收到连接提醒时，在 Codex 的 MCP servers 里添加 Streamable HTTP 服务 `https://stitch.googleapis.com/mcp`。用自己的 Stitch 账号授权。如果使用 API Key，在本机配置 `X-Goog-Api-Key` 请求头。验收别人分享的 Stitch 项目时，你的 Stitch 账号需要有项目读取权限。配置完成后回到当前聊天说「已配置，继续」，Codex 会重试刚才的链接。[Stitch MCP 官方设置](https://stitch.google.com/docs/mcp/setup) · [Codex MCP 指南](https://learn.chatgpt.com/docs/extend/mcp)

## 以后怎么发链接

在这个 Codex 工作区单独贴单屏链接，就会启动本流程。也可以用这句一起说明交付要求。

> 请按这个工作区的 Stitch 高保真验收流程检查这张屏幕。〔粘贴 Stitch 屏幕预览链接〕。给我当前提问的进度和预计剩余时间，以及验收报告、运行图、差异图。基准等我确认后再保存。

- **单屏预览链接**直接对应一张屏幕。只发**多屏项目链接**时，先说要验收哪几张，或让 Codex 列出屏幕供选择。
- 第一次验收某个版本时，Codex 会核对项目和屏幕，通过 MCP 取原始 HTML 和可用对照图，再准备任务清单并运行。同一屏幕与版本已有证据时，可以让它复跑。设计版本变更时重新登记。
- 若要验收已开发的前端，补一句「也比较本地路由」，附上已启动的应用地址或实现文件路径。

## 结果去哪看

每次输出到新的 `runs/` 子目录。

| 文件 | 可以看什么 |
| --- | --- |
| `report.md` | 先打开这里。看逐项检查、像素一致率、素材问题、未验证项和复跑命令 |
| `review.html` | 在还原度旁点「查看高清图」，默认适应宽度，可切换到原始尺寸 |
| `stitch-source-original.html` 和 `stitch-reference-*` | 实际取得的 Stitch HTML 原件及对照截图 |
| `source-run-*.png`、`implementation-run-*.png` | 原始导出和已指定实现的运行图，默认从真实布局直接渲染 3 倍 PNG |
| `*-diff.png` 和 `results.json` | 同范围截图的差异图，以及供复查的逐项结果 |

拿不到 Stitch 原始截图时，报告会标明使用同屏在线预览抓图，或把该项标为未验证。像素一致率按指定视口计算，页面文案、区块顺序和按钮另有断言。用户审阅后才另行保存基准。

## 工具包含哪些文件

| 文件 | 用途 |
| --- | --- |
| `README.md` | 这份使用指南和可复制的提示词 |
| `AGENTS.md`、`SKILL.md` | 告诉 Codex 怎么取证、更新本次提问进度和预计剩余时间、交付报告 |
| `scripts/` | 解析 Stitch 链接、用 Chrome 渲染、检查内容、生成像素差异和高清复核页 |
| `references/delivery-rules.md` | 完整的七条高保真交付规则，包含取证、迁移、验收和基准确认 |
| `references/job.md` | 单张屏幕的验收清单格式和最小示例 |
| `package.json`、`package-lock.json`、`tests/` | 依赖版本和工具自身的回归测试 |

## 已有任务清单，从终端运行

在工具目录执行，替换示例中的链接和路径。

```sh
npm ci
node scripts/audit.mjs '<你的 Stitch 屏幕链接>' --job '<你的任务清单.json>' --out 'runs/review-01'
```

清单位于 `jobs/<projectId>/<screenId>.json` 时可以省略 `--job`，此时请用含屏幕 ID 的链接。复跑时把 `--out` 改成新目录。已有原件和清单的终端运行无需连接 Stitch MCP，引用外部字体或图片的页面仍需能加载这些资源。`node scripts/audit.mjs '<你的 Stitch 链接>' --describe` 可以查看链接中的项目与屏幕标识。`npm test` 可以检查链接解析、任务绑定、输出目录保护、像素比较和截图尺寸规则。

终端命令使用事先准备的原件与清单。只有 Stitch 链接时，先走上面的 Codex 取证流程。
