# Changelog

本文件按 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 组织，
版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

## [0.2.5] - 2026-12-01

### 修复（跨会话定位偶发失败）

0.2.4 的周期性重试在**跨会话切换**时仍会偶发失败：会话刚切换时宿主
`openState` 还停留在非 `"open"`，此时 `loadThrough` 是 no-op，重试只是空转。
加入宿主自己的就绪门禁：`session.getSnapshot().openState === "open"`
（判据见 `@deepseek-ai/dsh-client-ui-reference` 的 "session is not open" 检查），
等会话真正 open 后再驱动翻页。

## [0.2.4] - 2026-12-01

### 修复（严重，冷启动定位失败）

0.2.3 的定位链在**冷启动（全新打开某会话）时仍会失败**，第二次点击才成功。
根因两个：

- `waitForSeqCoverage` 只在 `baseSeq` 变化时才调用 `loadThrough`。会话刚
  openSession 出来时宿主 `openState` 尚未到 `"open"`，此时 `loadThrough` 是
  no-op：`baseSeq` 不变 → 之后再也不会重试，一路空转到超时。改为按
  **时间间隔**（2 秒）重试，覆盖 openState 尚未就绪的窗口。
- 超时 20 秒对冷启动不够：宿主历史是惰性加载，首次打开要现翻几千上万条
  事件才能覆盖目标 seq（实测约 30s+）。提升到 45 秒。

## [0.2.3] - 2026-12-01

### 修复（严重，0.2.1/0.2.2 的滚动方案确实无效）

**更正**：0.2.1/0.2.2 里「绝对坐标 + 收敛循环」的滚动方案**实际不成立**。
真机逐帧实验证明：任何外部写 `scrollTop` 都会被宿主「阅读位置保留」机制
（`reclaimBelow`/`preservePosition`）在数百毫秒后重算掉——干净对照实验中
设 `scrollTop=1000`，506ms 后一次性跳到 8933。之前声称的「验证通过」是
误把延迟截图里「恰好有内容」当成了成功，在此更正。

本次改为**让宿主自己滚**，这是唯一可靠的路径：

- **用宿主轮次导航**：侧栏轮次轨的「跳转到第 N 轮 / 加载并跳转到第 N 轮」
  按钮（宿主内部走 `navigateToTurn`，加载 + 滚动 + 位置保留一整套由宿主完成）。
  插件只做：拿目标节点 turn → 滚动虚拟 rail 让对应按钮渲染 → 点它 → 等渲染后 flash。
- **修复历史翻页漏调用**：`waitForSeqCoverage` 里判断需要翻页后只记了
  `lastTried`，**漏调 `session.loadThrough(seq)`**，导致快照永远停在初始窗口
  （seq 10229 起），取到的"最近节点"根本不是目标（错跳到第 62 轮）。已补上。
- **覆盖校验**：翻页后若快照最旧 seq 仍 > 目标 seq，宁可降级为「只打开会话」，
  也不把用户带到错误位置。

真机验证：S3269（turn 7）/ S638（turn 11）两条不同命中，`targetRect=100`
稳稳落在视口内，`atBottom=false`。契约测试同步更新为「必须走宿主 rail 导航、
禁止直接写 scrollTop / scrollIntoView」。139 个测试全绿。

## [0.2.2] - 2026-12-01

### 修复（严重）

- **点任意命中都跳到会话最下方**：根因是**分批加载**。宿主的
  `loadThrough(seq)` 在 baseSeq 覆盖目标后仍会继续把更早的历史往列表顶部插，
  scrollHeight 实测从 14549 涨到 30814、15954 涨到 20918，滚动位置被整段挤走
  （top 从 0 被平移到 16265）。
- **废弃 `scrollIntoView` 定位**：宿主是虚拟长列表，实测 `scrollIntoView`
  只挪 634px 就停（目标在视口上方 12668px），永远不到位。
- 改为**绝对文档坐标 + 收敛循环**：
  `absTop = scroller.scrollTop + rowRect.top - scrollerRect.top`，
  减去半个视口高置中；随后等 DOM 稳定并用绝对坐标重算再滚，
  直到目标行真正落在视口内（实测 2 轮收敛，落点稳定）。

### 测试

- 更新「必须显式置 scrollTop」契约为「必须绝对置位 + 禁 scrollIntoView」，
  防止再退化到无效方案。

## [0.2.1] - 2026-11-15

### 新增

- **点搜索结果直接跳到那句话**（此前只能打开会话后手动往上翻）：
  - 引擎在每条命中上新增可选 `seq`（envelope 事件序号），随 agent 工具与 GUI 结果
    一起下发；工具输出 schema 同步声明（`additionalProperties:false` 下可选字段必须
    显式声明，否则抛 `ToolOutputError`）。
  - GUI 打开会话后驱动 `session.loadThrough(seq)` 把历史窗口翻页覆盖目标，
    取事件 seq 最近的 chat 节点（同 turn 内优先 `user`，其次 `context`），
    经宿主渲染行的 `data-chat-anchor-key` 锚点 DOM 定位，滚动居中并短暂高亮。
    整条链照 `@deepseek-ai/dsh-experimental-session-inspector` 的
    `InspectorChatRevealer` 思路实现；任何一步失败都静默降级为「只打开」
    （例如命中内容已被 compaction 压缩掉）。
  - 多条命中的会话在结果行下展开最多 4 条可点子行：点哪条跳哪条；
    Enter / 整行点击取首条命中定位。
  - 真 subagent（`origin:'subagent'`，需 SubagentAddress 打开）暂不定位。
  - 定位带令牌竞态守卫：新一轮跳转让旧轮的所有等待循环失效。

### 修复

三个 bug 曾让整条定位链静默失效（症状收敛为「点结果只打开会话、永远不跳」），
均在真机（ego browser）复测两条不同命中定位后确认：

- **client bundle 漏注入 `sessions` / `uiConversation`**：`ctx.sessions` 读取时
  抛 `cannot get property "sessions" without inject`，定位链第一步就断，
  且旧代码把异常吞掉，表面看不出问题。已在 `lib/client.js` 的
  `exports.inject` 与 `package.json` 的 `dsh.client.inject` 补齐（短服务名写法
  与官方 `dsh-easyrewrite` 一致）。
- **覆盖判定用了错误坐标系**：原用节点 `anchorSeq`（渲染排序序号）判断历史窗口
  是否覆盖目标，与事件 seq 是两套编号，导致 `loadThrough` 一次都不触发。
  改用宿主暴露的 `session.baseSeq`（已加载窗口最旧事件 seq），判据与宿主
  `loadThrough` 内部的短路条件对齐（`baseSeq <= seq`）。
- **节点匹配落点错**：事件 seq 最近的节点可能是 `command` / `tool-call`（这类
  节点没有 `location.turn`），而命中文本实际渲染成 `user`（user/message）或
  `context`（inbox 注入消息）节点。改为「取 seq 最近节点 → 同 turn 内优先
  user，其次 context」。
- **滚动被宿主 follow-tail 拉回底部**：只调 `scrollIntoView` 会被宿主「跟尾部」
  逻辑立刻拉回（实测目标行落在视口上方约 18 万 px 处）。现先
  `scrollIntoView` 居中，再显式计算并置位滚动容器 `scrollTop`。

新增 4 条客户端契约测试（inject 必需项、baseSeq 覆盖判据、同 turn user/context
优先、显式 scrollTop）作为回归防线；`dsh.client.inject` 的旧断言要求「必须全部
是 `@deepseek-ai/` 包名」与实际不符（官方插件也用短服务名），已放宽并加断言。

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
