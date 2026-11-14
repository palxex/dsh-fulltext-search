# Changelog

本文件按 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 组织，
版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

## [0.2.1] - 2026-11-15

### 新增

- **点搜索结果直接跳到那句话**（此前只能打开会话后手动往上翻）：
  - 引擎在每条命中上新增可选 `seq`（envelope 事件序号），随 agent 工具与 GUI 结果
    一起下发；工具输出 schema 同步声明（`additionalProperties:false` 下可选字段必须
    显式声明，否则抛 `ToolOutputError`）。
  - GUI 打开会话后驱动 `session.loadThrough(seq)` 把历史窗口翻页覆盖目标，
    在 chat 视图节点里取 `anchorSeq` 最近节点，经宿主渲染行的
    `data-chat-anchor-key` 锚点 DOM 定位，滚动居中并短暂高亮。整条链照
    `@deepseek-ai/dsh-experimental-session-inspector` 的
    `InspectorChatRevealer` 思路实现；任何一步失败都静默降级为「只打开」
    （例如命中内容已被 compaction 压缩掉）。
  - 多条命中的会话在结果行下展开最多 4 条可点子行：点哪条跳哪条；
    Enter / 整行点击取首条命中定位。
  - 真 subagent（`origin:'subagent'`，需 SubagentAddress 打开）暂不定位。
  - 定位带令牌竞态守卫：新一轮跳转让旧轮的所有等待循环失效。

## [0.2.0] - 2026-11-11

### 变更（破坏性）

- **agent 工具改名 `session_search` → `session_fulltext_search`**。DSH 自带的实验
  子插件 `@deepseek-ai/dsh-tool-session-query` 也注册名为 `session_search` 的工具，
  两个插件同时启用时工具名会互相覆盖 / 注册失败。新名不在上游保留名单内。
- **typert remote 命名空间改名 `sessionSearch` → `sessionFulltextSearch`**（服务名
  `sessionFulltextSearchRemote`、编解码类型 `…Query` / `…Result` 同步改名）。
- client 侧加载 id 与 locale 命名空间 `session-search` → `session-fulltext-search`。
- 避让范围按上游全名单预先覆盖：`session_search`、`session_event_search`、
  `session_trace`、`session_event_trace`、`session_event_read`。

### 新增

- `lib/index.js` 导出 `RESERVED_SESSION_TOOL_NAMES`（上游名单快照）、
  `FULLTEXT_SEARCH_TOOL_NAME` 与 `assertNoReservedToolName()`，工具注册前先自检。
- `test/naming.test.js`：命名撞车回归测试，任何一处改回旧名即测试报红。
- README 双语新增「命名」章节，说明改名理由与后续改名纪律。

## [0.1.0] - 2026-10-05

首个版本，许可证 **AGPL-3.0-only**。

### 新增

- 跨会话全文搜索：遍历本地全部会话记录（zstd 压缩与明文两种存储），按关键字
  返回命中会话、行号与上下文行。
- 两种调用入口：agent 工具 `session_search`，以及供侧栏搜索面板使用的
  `sessionSearch` typert remote 服务。
- 兼容 DSH 0.2.0-rc.2 会话记录格式，覆盖 v2/v3/v4 三代日志命名。
- subagent 子会话默认剔除（打不开），可通过 `includeSubagents` 打开。
- 搜索范围筛选：面板内六个标签（全部 / 用户 / 助手 / 思考 / 工具 / 其他）即时切换，
  每条命中带 `kind` 与 `group` 标注来源。**默认只开「用户」**：全量匹配会把模型
  思考块与命令输出一起算作命中（实测搜 discovery 时 20 个会话里 15 个是这么来的），
  需要时点「全部」或逐项打开。
