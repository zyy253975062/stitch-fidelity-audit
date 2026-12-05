---
name: stitch-fidelity-audit
description: 用户单独发 Stitch 链接，或要求在 Codex 预览、还原及验收已确认的 Stitch 屏幕时使用。
---

# Stitch 到 Codex 高保真预览与验收

开始前读取并遵守完整的 [Stitch 页面高保真交付规则](references/delivery-rules.md)。原始导出、迁移实现、业务接入和基准保存按用户已授权的阶段执行。遇到截图、原始代码或已确认清单冲突，先记录差异再请用户取舍。

这项工作把指定屏幕、指定版本的原始导出在 Codex 清楚、稳定地呈现出来，并用证据核对还原效果。运行命令只写新的证据目录，默认交付阶段到高清复核为止。

## 第一步检查 Stitch MCP

- 收到链接后发现当前会话可用的 Stitch 工具。用一次只读的 `get_screen` 或 `list_screens` 核对权限和屏幕。能读时继续取原件。
- Stitch 工具不可用时，主动提示连接 MCP，并保留这次链接及任务范围。提示包含 Codex 设置中的「MCP servers」、服务器类型 Streamable HTTP、地址 `https://stitch.googleapis.com/mcp`，以及用自己的 Stitch 账户在本机完成授权的方式。使用 API Key 时，请求头为 `X-Goog-Api-Key`。请用户在本机填写凭据。[Stitch 设置](https://stitch.google.com/docs/mcp/setup) · [Codex MCP 配置](https://learn.chatgpt.com/docs/extend/mcp)
- 已有连接但读到登录页或访问被拒时，指出需要登录、授权或项目所有方开通读取权限。连接完成后重试原链接。只有完成实际只读复查后才报告已连通。需要人工处理且耗时未知时显示剩余时间待定。

## 从原件到预览

1. 在技能目录运行 `node scripts/audit.mjs '<Stitch 链接>' --describe`。有项目和屏幕 ID 时，通过 Stitch MCP 的 `get_screen` 核对。项目链接用 `list_screens` 查看目录，只在本轮屏幕、版本已经指定时继续取原件。
2. 调用 Stitch MCP 的 `download_file`，参数来自 `get_screen` 返回的 `htmlCode.name` 和 `screenshot.name`。保留原始 HTML/CSS 和图片字节。MCP 无截图时，可通过浏览器打开同一张屏幕的由 Stitch 提供的独立预览，按设计宽度抓取报告区域，排除 Stitch 工具栏和浮层界面。保留真实编码，标记 `stitch-live`、像素尺寸、取景范围和时间。两种图都得不到时留空并报告。校验 HTML 和图片格式，确认展示的是同一张指定页面。
3. 依据原图、原始代码及已确认需求登记用例，见 [任务清单](references/job.md)。指定原图范围、测试视口、待核对的内容及状态。记录来源冲突并等待用户取舍。没有应用路由时只独立跑原始导出。新版本使用新的清单、原件路径及运行目录。
4. 在技能目录按需 `npm ci`，然后运行 `node scripts/audit.mjs '<Stitch 屏幕链接>' --job '<任务清单.json>' --out '<新的输出目录>'`。依赖 Node.js 20+ 和本机 Google Chrome。把报告首页、原尺寸图或替代对照、首屏/全页运行图、差异图和未验证项交给用户。还原度旁提供「查看高清图」，指向对应的 Codex 运行图。用 `review.html` 打开放大查看，批量汇总时也保留各屏的高清入口。视觉一致率是可追溯的观测值，验收结果保留人工判读和批准环节。

已登记的屏幕可直接把链接传给命令，默认清单位于 `jobs/<projectId>/<screenId>.json`。新链接由 Codex 先用上述 MCP 步骤准备清单，命令本身不登录 Stitch。手头已有原件时也可按[清单说明](references/job.md)自行登记。

复核页打开高清图时默认适应宽度，可切换到原始尺寸。

## 技术差异和后续开发

字体、素材或截图时机有问题时，先核对确切来源，修正可确定的加载和取景条件后复跑。可复现的 UI 实现问题保留独立候选版本，保留原件与前后证据，并按用户授权决定是否改动。脚本执行渲染、内容检查、像素比对和出报告。前端迁移、设计变更和基准保存按交付规则另行确认。
