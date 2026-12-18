# AI 能力架构升级规划（2026-12-16）

## 行业共识（调研）
- 多 Agent 分工：编剧/提取（角色圣经+风格 DNA）/分镜/视觉/音频/合成，事件驱动+任务队列（AlphaDrama、MicroDrama、Seedance Drama Maker）。
- 一致性靠「锚点」：角色定妆照锁定→关键帧图生视频（I2V），不用文生视频；装扮/场景状态变体图按分镜派生并去重（Seedance）。
- 状态驱动：显式生产状态（角色/服装/场景/道具/机位/上一帧）+ 生成前风险门控 + 生成后 AI 审核（一致性/物理/语义）回写记忆（DramaFlow 论文）。
- 头部产品：Seko（商汤）SekoIDX 一致性引擎+SekoTalk 多人对口型、无限画布节点式创作、100 集上下文。
- 视频模型原生音画同步（Kling 3/Veo 3.1/Seedance 2.5 长镜头 30s、多参考图）成为主流，TTS+对口型为补充路线。

## 本项目现状
已有：5 Agent（SKILL.md+SSE）、15+ 供应商预设、演员建模雇佣、批量执行器、成本统计、Edge TTS 兜底、Agnes 文/图/视频。
短板：视频队列无重试/无备用供应商；演员无一键定妆照；分镜图未强制引用角色锚点；无生成后审核；云端无 FFmpeg 合成；无字幕对齐；供应商能力（参考图数/时长/原生音频）未建模，路由靠人选。

## 升级架构（四层）
1. **能力层 Provider Capability Registry**：每个供应商/模型声明能力（模态、参考图上限、时长、分辨率、原生音频、并发、单价、免费额度），生成请求按能力+成本+健康度自动路由，失败自动切备用（视频队列满→重试→切供应商）。
2. **状态层 Production State**：剧集级显式状态对象（角色锚点图、装扮变体、场景状态、风格 DNA、上一帧），分镜生成时注入，变体去重缓存；演员定妆照一键生成四视图作为锚点源。
3. **质量层 Quality Gate**：生成前校验（提示词完整性、参考图绑定、时长与台词匹配）；生成后 VLM 审核（角色一致性/语义/物理）打分，不合格自动重生成（限次），审核结果回写状态。
4. **流水线层 Pipeline Orchestrator**：任务队列化（排队状态可见、可取消、断点续跑）、字幕 ASR 对齐、浏览器端 ffmpeg.wasm 合成兜底云端无 FFmpeg。

## 分期
- P1 可靠性：视频自动重试+备用路由、演员一键定妆照（锚点）、分镜图强制引用角色参考图。
- P2 质量：生成后审核+自动重生成、字幕对齐、能力注册表。
- P3 体验：无限画布节点视图、云端合成、原生音画同步模型接入（Seedance/Kling 预设补全）。

## 开源项目参考（2026-12-16 补充调研）
- Toonflow-app 24.5k：无限画布+Agent+可视化工作流、MCP/插件——画布与扩展性标杆。
- 上游 huobao-drama（chatfire-AI）18.4k：本项目上游同源，一句话全自动。
- Jellyfish 7.7k：结构化分镜、一致性管理、镜头准备（shot prep）概念。
- ArcReel 7.6k：资产（角色/场景/道具）+剪映草稿导出+费用追踪。
- ViMax（HKUDS）8.3k MIT：导演/编剧/制片 Agent、Novel2Video RAG 跨章一致性、AutoCameo 照片入剧、逐镜参考图选择与连续性校验。
- manju-studio：零依赖免费出片；一致性六件套（三视图设定图锁定、外貌锚点原样注入、出场白名单、提示词顺序、固定种子、参考图传递）；逐镜头重画保留历史版本；剪映/FCPXML 导出；MCP 工具。
- VideoAgents：119 Agent/17 部门、人工签核门、八项 QA 并行审查（逻辑/一致性/时间线/世界观/画面/音频/安全/版权）、版本 A/B 对比。
- BigBanana：Script-to-Asset-to-Keyframe 工作流。
- 组件层：IndexTTS/CosyVoice/Qwen3-TTS（配音克隆）、InfiniteTalk/MultiTalk（口型）、whisperX/VideoCaptioner（字幕）、MMAudio（音效）、MiniMax-H3/LTX-2（音视频联合生成）。
借鉴优先级：一致性六件套（低成本高收益）→ 逐镜版本历史+重画 → QA 审查门 → 剪映草稿导出 → 无限画布 → MCP 暴露。

## 深挖：Toonflow / Jellyfish（只读分析，未搬代码）
### Toonflow（Vue3+VueFlow 画布，Bun monorepo，桌面/移动/Web/Server 多端）
- 节点插件体系：packages/nodes（文本/图片/视频/音频生成节点、帧分析、TrumanMap）、nodeScaffold 脚手架、pluginServer，功能以插件交付。
- Agent 团队包：teams/storyboardTeam（members+knowledge+skills+team.json 声明式团队）；tools 层（canvas/assetOperator/ffmpeg/sandbox/webSearch/askUser）；skills（canvas/workflow SKILL.md）；mcp 包对外暴露。
- 多租户、22 语言、统一文件操作入口（原子写）、工作区文件模型（画布=JSON 快照）。
- 借鉴：节点插件化生成单元、声明式 Agent 团队、工具层与技能层分离、MCP 对外。
### Jellyfish（FastAPI+React，任务执行架构最扎实）
- 任务唯一真相源：tasks 表五状态+stage/progress，TaskService 唯一写入口，独立 Worker 进程（无 Redis），并发配额（文本4/提交4/轮询8/下载4/远端在途32）。
- 输入快照冻结：受理时冻结模型/供应商/地址/参数，凭据运行时读；远端只提交一次，ID 后轮询，重启续查同一 ID，受理未知不重发（防重复扣费）。
- 生成与采用分离：输出 published/conflicted/skipped，用户新编辑不被生成结果覆盖（版本 CAS）；Take 机制+粗剪确认。
- 模型能力声明/有效能力/能力验证三级，供应商配置与模型绑定分离，交付桶与项目存储分离。
- 六部门专业输出契约、场次工作台（对象准备→分镜任务）、固定修订与文件保护、领域术语表+ADR 文档体系。
- 借鉴：任务快照+防重复提交、生成/采用分离、能力三级模型、并发配额——直接对应我们视频队列与可靠性短板。
