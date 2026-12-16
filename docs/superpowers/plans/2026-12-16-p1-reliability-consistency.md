# P1 详细计划：任务可靠性 + 一致性六件套 + 演员定妆照（2026-12-16）

依据：`docs/superpowers/specs/2026-12-16-ai-architecture-upgrade.md`（含 Toonflow/Jellyfish 深挖结论）。
原则：沿用现有配置与代码结构，只加表字段不删改（生产库 `prisma db push` 安全）；分支 + PR + Vercel Preview 确认后合并，不直推 main；Preview 连生产库，验证操作按生产对待。

## 现状核查（写计划时实测代码）

- `withAiRetry`（`src/lib/ai-config.ts`，429/5xx/网络抖动指数退避 2s→8s→20s）**只接了 Agent 的 LLM 调用**（`src/lib/agents/factory.ts` 两处），图片/视频生成没接——这正是 Agnes 队列满直接报错的落点。
- `VideoGeneration` / `ImageGeneration` 表已有 status/taskId/errorMsg/costCredits，但没有：输入快照、重试次数、受理状态（是否已提交远端）、采用状态。
- `reference-collector.ts` 已有 `collectStoryboardReferences` / `buildConsistencyPrompt` / `extractVisualFingerprint`，`generate-image` 路由已在用；缺的是「出场角色锚点强制绑定 + 无锚点时显式提示」，以及演员定妆照作为锚点源。
- `actor-modeling.ts` 的 `buildActorImagePrompt(actor, shotType)` 已写好（正面/侧面/全身/表情），演员 UI 定妆照目前只能手动粘贴 URL。
- `batch-runner.ts` 已有并发控制/取消/失败收集，P1 复用，不重写。

## 三条并行轨道（文件范围互不重叠，可同时派 Codex）

### 轨道 A：生成任务可靠性（借 Jellyfish 任务快照，sol high）

范围：`prisma/schema.prisma`（只加可空字段）、`src/lib/ai-config.ts`、`src/app/api/ai/generate-video/route.ts`、`src/app/api/ai/generate-image/route.ts`、`src/app/api/ai/poll-status/route.ts`、新增 `tests/generation-reliability.test.ts`。

1. `VideoGeneration`/`ImageGeneration` 加字段：`inputSnapshot String?`（受理时冻结 provider/model/prompt/参考图/参数 JSON，**不含 Key**）、`attemptCount Int @default(0)`、`submitState String @default("not_submitted")`（not_submitted/submitted/unknown）、`adoptState String @default("pending")`（pending/published/conflicted/skipped）。
2. 图片/视频生成接 `withAiRetry`，但区分阶段：**提交前**失败（队列满 503/429、连接失败）可自动重试；**已拿到远端 taskId 后只轮询不重发**；提交结果未知（超时且无 taskId）标记 `submitState=unknown` 并停止自动重试，UI 提示人工确认——防重复扣费。
3. 队列满类错误延长退避（视频单独档：30s→90s→240s，上限 3 次），重试状态写回记录，`poll-status` 返回 attemptCount/submitState 供前端展示「排队重试中（第 n 次）」。
4. 生成与采用分离（最小版）：生成完成只写生成记录；写回 Storyboard.firstFrameUrl/videoUrl 前比对 `updatedAt`，用户在生成期间改过该镜头则标记 conflicted、不覆盖，UI 提示二选一。此项若牵动面大可拆到 P1.5，先在 PR 描述标注。

验收：新增单测覆盖「队列满重试后成功」「已提交不重发」「unknown 不自动重试」「conflicted 不覆盖」；tsc 零错误；全量测试全绿；本地用 Agnes 图片跑通一次、视频队列满时能看到重试状态（视频实际出片仍取决于下午队列重试结果，不作为合并门槛）。

### 轨道 B：演员一键定妆照（sol medium）

范围：新增 `src/app/api/actors/[id]/generate-portraits/route.ts`、`src/components/actor-studio.tsx`、`src/lib/api.ts`、新增 `tests/actor-portraits.test.ts`。

1. 接口：POST {shotTypes?}，默认四视图；逐张用 `buildActorImagePrompt` + 当前图片供应商（默认 Agnes，沿用设置页已选供应商）生成，串行（免费并发低），单张失败不中断其余，返回每张结果。
2. 生成成功写入 `Actor.referenceImages`（带 label），已有同 label 图片时追加不覆盖，用户在 UI 选主图；正面图自动设为锚点（styleLock 打开时锁定）。
3. UI：演员编辑弹窗定妆照步加「一键生成四视图」按钮 + 逐张进度/失败重试；生成中禁用重复点击。

验收：本地建演员→一键生成至少正面图成功落盘并回显（Agnes 图片已实测 14–15s/张）；失败时错误友好提示（复用 friendlyUpstreamError）；tsc/测试全绿。

### 轨道 C：一致性六件套落地（astra medium，纯函数为主）

范围：`src/lib/reference-collector.ts`、`src/lib/actor-modeling.ts`（只加导出）、新增 `tests/consistency.test.ts`；不改路由（路由接线随轨道 A 合并后小步跟进，避免同文件冲突）。

1. 外貌锚点原样注入：角色 appearance/visualFingerprint 拼成固定锚点段，每镜提示词**原样**带入，不经 LLM 改写；提示词顺序固定为「锚点→场景→动作→镜头」。
2. 出场白名单：分镜出场角色集合显式传入，只注入在场角色锚点，未出场角色不进提示词（防串脸）。
3. 参考图传递：锚点图（演员正面定妆照/角色主形象）排参考图首位并去重；无锚点图时返回显式 warning 字段而非静默。
4. 固定种子：供应商支持 seed 时由 dramaId+characterId 哈希派生固定种子（不支持则忽略，不报错）。

验收：纯函数单测覆盖锚点原样性、白名单过滤、参考图排序去重、无锚点 warning、种子稳定性；tsc/测试全绿。

## 派活与合并顺序

1. 三轨并行派 Codex（A: gpt-6.1-sol high；B: gpt-6.1-sol medium；C: gpt-6-astra medium），各自文件范围如上，互不重叠。
2. 全全逐轨看 diff、复跑 tsc+全量测试；本地全流程冒烟（建剧→提取→分镜→Agnes 出图→演员定妆照→雇佣）。
3. 合成一个分支 `feat/p1-reliability` 开 PR 出 Preview（只加字段，db push 安全，PR 描述标注）；用户确认后 squash 合并。
4. 合并后观察：下午 Agnes 视频重试结果验证轨道 A 的重试/状态展示；云端合成（ffmpeg.wasm）与 P2 质量审核另行排期，不混入 P1。

## 风险与不做

- 不引入 Redis/独立 Worker（Vercel 无常驻进程）：重试在请求/轮询路径内完成，长退避靠状态落库+前端轮询触发，不假装有后台队列。
- 不搬 Toonflow/Jellyfish 代码，只借鉴任务快照/防重复提交/生成采用分离的设计。
- SenseNova 图片等 Key 修好后再作为备用供应商接入，不阻塞 P1；备用供应商自动切换留到能力注册表（P2），P1 只做同供应商重试。
