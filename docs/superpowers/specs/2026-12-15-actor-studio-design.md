# 大版本迭代设计：思考渲染 + 资产库 + AI 演员建模雇佣

用户 2026-12-15 批准。分三阶段，每阶段 Preview 确认后合并。

## 阶段一 思考/工具调用渲染（agent-execution-panel）
- 思考条目默认折叠为一行摘要，可展开全文；流式思考实时更新摘要
- 工具调用卡片化：工具名、参数摘要、状态（运行中/成功/失败）、耗时
- 工具结果与对应调用配对展示，长 JSON 折叠
- 自动滚动可暂停（用户上滚时停，回到底部恢复）

## 阶段二 AI 演员建模
新模型 Actor（独立表，db push 只加表）：
- 基础：name, gender, ageRange, height, bodyType
- 外形建模 appearanceModel JSON：faceShape, hairstyle, hairColor, skinTone, temperament[], signatureFeatures
- 表演建模 performanceModel JSON：personality, genres[], emotions[], dialogueStyle, actingNotes
- 声音建模 voiceModel JSON：voiceId, voiceStyle, speed, accent
- 定妆照：referenceImages JSON（正面/侧面/全身/表情组，带 label）
- 一致性：visualFingerprint JSON, styleLock
- 状态：status draft/ready（建模完整度校验），tags, userId, isPublic
API：/api/actors CRUD + /api/actors/[id]/generate-portrait（复用图片生成）+ 完整度计算纯函数可测。
UI：资产库新增「AI 演员」分类，演员卡片 + 建模编辑器（分步表单：外形/表演/声音/定妆照）。

## 阶段三 雇佣 + 资产库打通
- 项目角色页「雇佣演员」：选 ready 演员 + 角色名/定位，创建 Character 并带入 appearance/personality/voice/referenceImage/visualFingerprint，Character.assetId 记录来源（或新增 actorId 字段）
- 资产库：搜索/标签筛选/详情抽屉/使用次数；项目资产沉淀到库
- 雇佣后分镜/图片/配音复用带入信息（现有链路已读 Character 字段）

## 约束
- 沿用现有配置与组件风格；表结构只加不删；Preview 连生产库，db push 只加表/加可空字段
- 每阶段 tsc 零错误 + 测试全绿 + Preview 自检
