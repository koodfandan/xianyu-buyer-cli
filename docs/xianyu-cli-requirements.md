# 闲鱼 CLI 需求文档

## 1. 文档目标

本文档用于定义一个面向闲鱼场景的命令行工具（CLI）产品需求，目标是先完成可落地的 V1 范围，再为后续自动化能力预留扩展空间。

## 2. 产品定位

### 2.1 产品名称

暂定名：`xianyu-cli`

### 2.2 产品定义

`xianyu-cli` 是一个帮助买家、个人卖家、小型工作室、二手交易研究者完成信息查询、商品管理、价格分析、商品筛选、风险识别、线索跟踪和半自动运营的命令行工具。

### 2.3 核心定位

不是“全自动黑盒机器人”，而是“可审计、可配置、以人工确认为主”的闲鱼买卖决策助手。

### 2.4 设计原则

1. 默认半自动，避免未经确认的高风险操作。
2. 默认本地优先，配置、缓存、导出数据尽量保存在本地。
3. 默认可追踪，每个命令都有日志、结果摘要和错误输出。
4. 默认可扩展，后续可以从 CLI 演进到 TUI、Web 控制台或定时任务系统。

## 3. 背景与机会

闲鱼场景中存在大量重复动作：

1. 查同类商品价格和成交参考。
2. 为买家筛掉高风险、价格虚高、描述不完整的商品。
3. 批量整理待发布商品资料。
4. 跟踪收藏关键词和竞品变化。
5. 归档聊天线索、商品链接、价格区间和发布时间。
6. 对多账号、多品类、多商品做统一管理。

目前这些动作大多依赖手工操作，效率低，且不便沉淀数据。CLI 的价值在于把“数据整理、查询分析、流程标准化”先工具化，再决定是否进入自动化阶段。

## 4. 目标用户

### 4.1 核心用户

1. 买家：希望快速筛选值得买的商品，降低踩坑概率。
2. 个人卖家：需要快速上架、调价、记录商品状态。
3. 小型工作室：需要管理多个商品和多个关键词监控任务。
4. 二手市场研究者：需要收集价格、类目、文案、发布时间等信息。

### 4.2 非目标用户

1. 追求无人值守大规模群控的人群。
2. 需要高并发爬虫采集平台的人群。
3. 需要绕过平台规则的灰黑产场景。

## 5. 产品目标

### 5.1 V1 目标

1. 能完成闲鱼信息查询和本地化管理。
2. 能同时支持买家决策辅助和卖家运营辅助。
3. 能沉淀商品、关键词、观察列表和分析结果。
4. 能提供清晰的命令结构，适合作为后续自动化底座。

### 5.2 V2 目标

1. 增加登录态管理和半自动交互能力。
2. 增加模板化发布、批量处理、通知和定时任务。
3. 增加更强的数据分析和报表能力。

### 5.3 非目标

1. 首版不追求完整覆盖闲鱼所有用户操作。
2. 首版不承诺完全自动发布、自动聊天、自动议价。
3. 首版不依赖未验证的官方开放接口作为唯一基础。

## 6. 关键假设

1. 闲鱼未必提供适合个人开发者稳定使用的公开 API，因此系统设计应支持多种适配层。
2. 早期产品更适合从“查询、整理、分析、导出”切入，而不是直接做高风险自动化。
3. 用户可以接受“本地登录态 + 浏览器辅助 + CLI 编排”的半自动方案。

## 7. 使用场景

### 7.1 典型场景

1. 输入关键词，抓取若干商品结果并导出 CSV。
2. 查看某个商品的标题、价格、卖点、发布时间、卖家信息摘要。
3. 站在买家视角，对搜索结果做价格分层、风险提示和值得联系排序。
4. 建立“游戏本”“iPhone 15”“相机镜头”等长期监控列表。
5. 记录自己准备卖的商品清单，生成发布素材草稿。
6. 每日对比竞品价格波动，给出调价建议。

### 7.2 高价值场景

1. 做某一品类的行情跟踪。
2. 帮买家在大量结果中快速挑出更优候选。
3. 帮卖家统一管理几十个商品的生命周期。
4. 把闲鱼数据与本地库存、图片、备注结合起来。

## 8. 功能范围

## 8.1 V1 必做功能

### A. CLI 基础框架

1. 提供统一入口命令：`xianyu`
2. 支持 `--help`、`--version`、`--json`
3. 支持用户配置初始化：`xianyu init`
4. 支持日志级别：`info`、`debug`、`error`
5. 支持本地配置文件和环境变量

### B. 搜索与详情查询

1. 关键词搜索商品
2. 按价格区间、类目、排序方式过滤
3. 查看单个商品详情
4. 输出结构化结果到终端
5. 支持导出 JSON / CSV
6. 支持按“价格优先”“低风险优先”“综合推荐”排序

建议命令：

```bash
xianyu search "iPhone 15" --min-price 3000 --max-price 4500 --limit 20
xianyu item <itemId>
xianyu search "ps5" --sort best-value
xianyu search "switch oled" --json > result.json
```

### C. 买家决策助手

1. 基于搜索结果生成候选商品清单
2. 对商品进行基础风险识别
3. 给出价格偏低、价格正常、价格偏高判断
4. 输出“优先联系”“继续观察”“谨慎购买”建议
5. 支持自定义权重，例如价格、成色、描述完整度、卖家活跃度

建议命令：

```bash
xianyu pick "iPhone 15" --budget 4500 --top 10
xianyu pick "Nintendo Switch" --sort low-risk
xianyu assess <itemId>
xianyu compare <itemId1> <itemId2> <itemId3>
```

### D. 观察列表 Watchlist

1. 新增观察关键词
2. 查看观察列表
3. 手动刷新观察结果
4. 记录最近一次结果快照
5. 对比新增商品、下架商品、价格变化

建议命令：

```bash
xianyu watch add "MacBook Air M2" --max-price 4500
xianyu watch list
xianyu watch run
xianyu watch diff <watchId>
```

### E. 本地商品库 Inventory

1. 维护本地待售商品信息
2. 保存标题、描述、期望价格、底价、成色、标签、备注、图片路径
3. 支持商品状态流转：`draft`、`ready`、`listed`、`sold`
4. 支持搜索、筛选、导出

建议命令：

```bash
xianyu inventory add
xianyu inventory list --status draft
xianyu inventory update <id> --price 1299
xianyu inventory export --format csv
```

### F. 模板与文案辅助

1. 维护发布标题模板
2. 维护描述模板
3. 基于库存信息生成发布草稿
4. 支持多品类模板

建议命令：

```bash
xianyu template add phone
xianyu draft generate <inventoryId> --template phone
```

### G. 数据导出与报表

1. 导出搜索结果
2. 导出买家候选排行和风险评估结果
3. 导出 watchlist 对比结果
4. 导出库存数据
5. 生成简单价格统计报告

建议命令：

```bash
xianyu report price "iPhone 15"
xianyu report pick "Sony A7C"
xianyu export all --out ./exports
```

## 8.2 V1 可选增强功能

### A. 登录态管理

1. 本地保存会话信息
2. 支持浏览器辅助登录
3. 登录状态检测与失效提醒

### B. 通知能力

1. 关键词命中新商品时提醒
2. 价格跌破阈值时提醒
3. 买家关注商品出现降价或新上架时提醒
4. 支持企业微信、飞书、邮件、Webhook

### C. 定时任务

1. 定时刷新 watchlist
2. 定时导出日报
3. 定时检查登录态

## 8.3 V2 功能

### A. 半自动发布

1. 从本地库存生成待发布表单
2. 自动填充浏览器页面字段
3. 用户确认后再提交

### B. 会话与线索管理

1. 记录买家咨询线索
2. 关联商品、用户、消息摘要
3. 记录议价历史和成交概率

### C. 调价策略

1. 基于竞品和历史记录生成建议价
2. 提供保守、均衡、快速出货三种策略

### D. 多账号支持

1. 多账号切换
2. 账号隔离配置
3. 账号级别任务与导出

## 8.4 暂不纳入范围

1. 自动群发消息
2. 自动回复机器人
3. 大规模无差别采集
4. 绕过风控或平台限制的能力

## 9. 命令结构建议

```bash
xianyu init
xianyu config set <key> <value>
xianyu login
xianyu status

xianyu search <keyword>
xianyu item <itemId>
xianyu pick <keyword>
xianyu assess <itemId>
xianyu compare <itemId1> <itemId2>

xianyu watch add <keyword>
xianyu watch list
xianyu watch run
xianyu watch diff <watchId>

xianyu inventory add
xianyu inventory list
xianyu inventory update <id>
xianyu inventory remove <id>

xianyu template add <name>
xianyu template list
xianyu draft generate <inventoryId>

xianyu report price <keyword>
xianyu export all
```

## 10. 用户流程

### 10.1 首次使用流程

1. 用户执行 `xianyu init`
2. 系统创建配置目录、数据库、日志目录
3. 用户设置默认导出路径、输出格式、通知方式
4. 如需登录态，执行 `xianyu login`

### 10.2 竞品监控流程

1. 用户新增观察关键词
2. 系统抓取搜索结果并存储快照
3. 用户下次执行刷新命令
4. 系统展示新增、降价、下架差异

### 10.3 买家挑选流程

1. 用户输入关键词和预算区间
2. 系统抓取候选商品并做基础评分
3. 系统输出推荐列表、风险提示和对比摘要
4. 用户选择继续观察、导出或进入单商品评估

### 10.4 本地上架准备流程

1. 用户录入库存商品
2. 绑定模板
3. 生成草稿
4. 用户手动检查后再进入发布动作

## 11. 数据模型建议

### 11.1 SearchResult

1. `id`
2. `keyword`
3. `itemId`
4. `title`
5. `price`
6. `sellerName`
7. `location`
8. `publishTime`
9. `url`
10. `snapshotAt`
11. `sellerSummary`
12. `riskFlags`
13. `score`

### 11.2 WatchTask

1. `id`
2. `keyword`
3. `filters`
4. `enabled`
5. `lastRunAt`
6. `lastDiffSummary`

### 11.3 InventoryItem

1. `id`
2. `title`
3. `category`
4. `condition`
5. `targetPrice`
6. `floorPrice`
7. `description`
8. `tags`
9. `imagePaths`
10. `status`
11. `notes`

### 11.4 Draft

1. `id`
2. `inventoryItemId`
3. `templateId`
4. `generatedTitle`
5. `generatedDescription`
6. `generatedAt`

### 11.5 BuyerAssessment

1. `id`
2. `itemId`
3. `priceLevel`
4. `riskFlags`
5. `descriptionScore`
6. `sellerScore`
7. `valueScore`
8. `recommendation`
9. `assessedAt`

## 12. 非功能需求

### 12.1 易用性

1. 常用命令 1 到 2 层即可完成。
2. 关键命令支持交互式输入。
3. 报错信息要说明原因和建议动作。

### 12.2 可靠性

1. 所有抓取、同步、导出命令可重试。
2. 对网络异常、登录失效、结构变化有明确错误分类。
3. 本地数据库损坏时可备份和恢复。

### 12.3 性能

1. 单次搜索默认在合理时间内返回首屏结果。
2. watchlist 批量执行时支持并发控制。
3. 导出 1 万条以内记录应保持可接受速度。

### 12.4 安全性

1. 敏感配置加密存储或至少隔离存储。
2. 不在日志中打印 Cookie、Token、手机号等敏感信息。
3. 默认不上传用户数据到第三方服务。

### 12.5 可维护性

1. 适配层和业务层分离。
2. 命令层、服务层、存储层结构清晰。
3. 关键模块具备单元测试和集成测试。

## 13. 合规与风险

这是项目成败的关键部分，必须在立项时明确。

### 13.1 平台风险

1. 页面结构可能频繁变化。
2. 登录态可能失效或触发安全校验。
3. 高频访问可能触发风控。

### 13.2 合规原则

1. 优先使用公开可访问信息。
2. 优先人工触发，不做默认后台高频轮询。
3. 对自动化动作增加显式确认。
4. 对账号相关能力设置风险提示。

### 13.3 产品策略

1. V1 先做数据工具，不把“自动发布”作为核心卖点。
2. 适配层抽象化，避免和某一种非稳定接入方式强耦合。
3. 所有高风险命令默认需要 `--confirm`。

## 14. 技术方案建议

## 14.1 推荐技术栈

1. 语言：TypeScript
2. 运行时：Node.js
3. CLI 框架：Commander 或 Yargs
4. 本地存储：SQLite
5. ORM：Drizzle ORM 或 Prisma
6. 配置管理：dotenv + 本地 config 文件
7. 表格输出：`cli-table3`
8. 日志：`pino`
9. 浏览器自动化：Playwright

## 14.2 架构分层

1. `commands/`：命令入口
2. `services/`：业务逻辑
3. `adapters/`：闲鱼接入适配层
4. `db/`：数据库与模型
5. `exporters/`：CSV/JSON/报表导出
6. `notifications/`：通知通道

## 14.3 接入策略

建议把“闲鱼数据接入”抽象成单独接口，避免产品被某一种实现方式锁死。

可选模式：

1. `public-page adapter`：基于公开页面信息读取。
2. `browser-session adapter`：基于浏览器会话读取和半自动操作。
3. `manual-import adapter`：用户手工导入链接或数据。

## 15. 版本规划

### 15.1 M0 原型版

目标：证明 CLI 结构可行。

范围：

1. `init`
2. `search`
3. `item`
4. `watch add/list/run`
5. `export`

### 15.2 M1 可用版

目标：让真实用户开始长期使用。

范围：

1. inventory
2. template
3. draft
4. report
5. 通知能力

### 15.3 M2 增强版

目标：进入半自动运营阶段。

范围：

1. login
2. browser-session adapter
3. 半自动发布
4. 多账号支持

## 16. 成功指标

### 16.1 产品指标

1. 用户能在 10 分钟内完成首次初始化和首次搜索。
2. 用户能在 3 分钟内建立一个 watchlist 任务。
3. 用户能将本地待售商品完整录入并导出草稿。

### 16.2 质量指标

1. 常用命令成功率大于 95%
2. 关键命令具备明确错误码
3. 本地数据不因异常退出而损坏

## 17. MVP 建议结论

如果现在立项，建议按下面的 MVP 收敛：

1. 先做“搜索 + 详情 + watchlist + 导出 + inventory”。
2. 同时补上“pick + assess + compare”三类买家命令，形成完整挑选闭环。
3. 不把“自动发布”和“自动聊天”放进第一版。
4. 技术上先做 Node.js + TypeScript + SQLite。
5. 闲鱼接入层单独抽象，先保留多实现兼容能力。
6. 产品宣传语应该是“闲鱼买卖决策助手 CLI”，不要一开始承诺全自动。

## 18. 下一步建议

需求文档确认后，下一步建议立即输出以下 3 份文档：

1. 命令设计文档：每条命令的参数、输出和错误码。
2. 技术架构文档：目录结构、模块边界、数据库设计。
3. MVP 开发排期：按 1 到 2 周迭代拆分任务。
