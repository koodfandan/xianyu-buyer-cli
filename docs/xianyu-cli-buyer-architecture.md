# 闲鱼买家 CLI 技术架构文档

## 1. 文档目标

本文档定义买家侧 CLI 的技术架构、模块边界、目录结构、数据存储方案和核心执行流程，作为实现阶段的工程蓝图。

## 2. 架构目标

1. 支持命令行快速迭代。
2. 把数据接入、规则判断、输出渲染分层。
3. 保证规则可测试、输出可复现。
4. 在接入不稳定时仍保留降级能力。

## 3. 技术选型

### 3.1 基础栈

1. 语言：TypeScript
2. 运行时：Node.js
3. CLI 框架：Commander
4. 本地数据库：SQLite
5. SQL 层：Drizzle ORM
6. 日志：`pino`
7. 表格输出：`cli-table3`
8. 配置解析：`zod`

### 3.2 选型理由

1. TypeScript 适合规则和数据结构约束。
2. Commander 足够轻，适合多命令结构。
3. SQLite 适合本地缓存、watchlist 和 shortlist。
4. Drizzle 的 schema 和迁移更适合 CLI 项目。

## 4. 总体架构

采用分层架构：

1. `commands`：命令入口和参数解析
2. `application`：用例编排
3. `services`：业务逻辑
4. `adapters`：闲鱼数据接入
5. `normalizers`：手机字段标准化
6. `rules`：价格和风险规则
7. `repositories`：数据库读写
8. `renderers`：终端输出与 JSON 输出
9. `exporters`：导出文件

## 5. 目录结构建议

```text
src/
  cli.ts
  commands/
    init.ts
    status.ts
    config/
      set.ts
    search.ts
    item.ts
    pick.ts
    assess.ts
    compare.ts
    save.ts
    shortlist/
      list.ts
      note.ts
      remove.ts
    watch/
      add.ts
      list.ts
      run.ts
      diff.ts
      remove.ts
    report/
      price.ts
    export/
      search.ts
      assess.ts
      checklist.ts
  application/
    search-items.ts
    pick-items.ts
    assess-item.ts
    compare-items.ts
    run-watch.ts
  services/
    pricing-service.ts
    risk-service.ts
    assessment-service.ts
    compare-service.ts
    shortlist-service.ts
    watch-service.ts
  adapters/
    xianyu/
      adapter.ts
      public-search-adapter.ts
      manual-import-adapter.ts
  normalizers/
    phone/
      normalize-brand.ts
      normalize-model.ts
      normalize-capacity.ts
      normalize-battery.ts
      normalize-condition.ts
      index.ts
  rules/
    pricing/
      baseline.ts
      price-level.ts
    risk/
      critical-rules.ts
      high-rules.ts
      medium-rules.ts
    recommendation/
      recommendation.ts
    uncertainty/
      uncertainty.ts
  repositories/
    search-snapshot-repo.ts
    shortlist-repo.ts
    watch-repo.ts
    assessment-repo.ts
  db/
    client.ts
    schema.ts
    migrations/
  renderers/
    terminal/
      render-search.ts
      render-pick.ts
      render-assess.ts
      render-compare.ts
    json/
      render-json.ts
  exporters/
    csv-exporter.ts
    json-exporter.ts
    markdown-exporter.ts
  config/
    load-config.ts
    default-config.ts
  types/
    item.ts
    assessment.ts
    watch.ts
    shortlist.ts
    errors.ts
  utils/
    logger.ts
    clock.ts
    ids.ts
    retry.ts
```

## 6. 模块职责

## 6.1 `commands`

职责：

1. 注册命令
2. 解析参数
3. 调用 application 层
4. 处理顶层异常和退出码

禁止：

1. 直接写业务规则
2. 直接拼 SQL
3. 直接操作适配器细节

## 6.2 `application`

职责：

1. 编排完整用例流程
2. 串联 adapter、normalizer、rules、repository
3. 决定最终返回结构

示例：

1. `pick-items.ts` 负责搜索、清洗、建立价格基线、计算风险、生成推荐列表。

## 6.3 `services`

职责：

1. 承载复用业务逻辑
2. 不感知 CLI 交互细节
3. 对 application 暴露稳定接口

## 6.4 `adapters`

职责：

1. 负责从外部来源获取原始数据
2. 返回统一原始数据结构
3. 隔离接入变化

首版适配器：

1. `public-search-adapter`
2. `manual-import-adapter`

## 6.5 `normalizers`

职责：

1. 从标题、描述、字段中提取手机标准化信息
2. 把非结构化文本变成规则层可消费的字段

## 6.6 `rules`

职责：

1. 计算价格基线
2. 判断价格标签
3. 命中风险规则
4. 生成推荐结论
5. 生成不确定性标记

要求：

1. 必须纯函数优先
2. 输入输出可测试
3. 不依赖数据库或终端状态

## 6.7 `repositories`

职责：

1. 处理 SQLite 数据读写
2. 提供业务友好的查询接口
3. 隐藏 ORM 细节

## 6.8 `renderers`

职责：

1. 将统一结果结构转换为终端可读文本
2. 控制首屏输出和信息密度
3. JSON 输出与终端输出分离

## 6.9 `exporters`

职责：

1. 生成 CSV / JSON / Markdown 导出文件
2. 保持导出格式稳定

## 7. 核心数据流

## 7.1 `pick` 数据流

```text
command
  -> application
  -> adapter.search()
  -> normalizer.normalizeItems()
  -> pricingService.buildBaseline()
  -> riskService.detect()
  -> assessmentService.recommend()
  -> renderer.renderPick()
```

## 7.2 `assess` 数据流

```text
command
  -> application
  -> adapter.getItem()
  -> normalizer.normalizeItem()
  -> pricingService.buildComparableBaseline()
  -> riskService.detect()
  -> assessmentService.buildChecklist()
  -> renderer.renderAssess()
```

## 7.3 `compare` 数据流

```text
command
  -> application
  -> adapter.getItems()
  -> normalizer.normalizeItems()
  -> compareService.compare()
  -> renderer.renderCompare()
```

## 8. 核心类型设计

## 8.1 `RawItem`

表示 adapter 输出的原始商品数据。

建议字段：

1. `itemId`
2. `url`
3. `title`
4. `price`
5. `description`
6. `publishTime`
7. `sellerName`
8. `imageUrls`
9. `sourceType`

## 8.2 `NormalizedPhoneFields`

建议字段：

1. `brand`
2. `model`
3. `capacity`
4. `color`
5. `version`
6. `batteryHealth`
7. `repairHistory`
8. `screenCondition`
9. `accessories`
10. `faceToFaceCheck`

## 8.3 `AssessmentResult`

建议字段：

1. `itemId`
2. `priceLevel`
3. `referencePriceRange`
4. `sampleSize`
5. `riskFlags`
6. `missingFields`
7. `questionChecklist`
8. `recommendation`
9. `reasonSummary`
10. `uncertaintyFlags`

## 9. SQLite 表设计

## 9.1 `search_snapshots`

用途：保存搜索快照和缓存。

建议字段：

1. `id`
2. `keyword`
3. `filters_json`
4. `snapshot_json`
5. `fetched_at`

## 9.2 `items_cache`

用途：缓存单商品抓取结果。

建议字段：

1. `item_id`
2. `url`
3. `raw_json`
4. `normalized_json`
5. `fetched_at`
6. `source_type`

## 9.3 `assessments`

用途：缓存评估结果，支持 compare 和 export 复用。

建议字段：

1. `id`
2. `item_id`
3. `assessment_json`
4. `sample_size`
5. `recommendation`
6. `assessed_at`

## 9.4 `shortlist_items`

用途：保存候选短名单。

建议字段：

1. `id`
2. `item_id`
3. `title`
4. `price`
5. `status`
6. `note`
7. `saved_at`
8. `updated_at`

## 9.5 `watch_tasks`

用途：保存 watchlist 任务。

建议字段：

1. `id`
2. `name`
3. `keyword`
4. `filters_json`
5. `enabled`
6. `last_run_at`
7. `created_at`

## 9.6 `watch_runs`

用途：保存每次 watch 运行结果摘要。

建议字段：

1. `id`
2. `watch_id`
3. `diff_json`
4. `new_count`
5. `price_drop_count`
6. `run_at`

## 10. 配置设计

## 10.1 配置文件位置

建议：

1. Windows：用户目录下应用专属配置目录
2. 支持 `--config` 覆盖

## 10.2 配置项

建议字段：

1. `output.format`
2. `export.dir`
3. `cache.ttlMinutes`
4. `watch.concurrent`
5. `defaults.limit`
6. `defaults.usePhonePreset`

## 10.3 配置校验

使用 `zod` 进行启动时校验，非法配置直接中断启动。

## 11. 规则层设计

## 11.1 规则组织方式

建议每条规则使用统一结构：

1. `code`
2. `level`
3. `title`
4. `match(input): boolean`
5. `buildReason(input): string`
6. `buildAction(input): string`

## 11.2 规则执行器

建议提供：

1. `runRiskRules(item, baseline)`
2. `buildPriceBaseline(samples)`
3. `classifyPrice(item, baseline)`
4. `buildRecommendation(input)`

## 11.3 规则版本

为避免后续输出不一致，建议给规则集加版本号：

1. `rulesVersion`

并写入 assessment 结果中。

## 12. 渲染层设计

## 12.1 终端输出要求

1. 首屏必须包含结论。
2. 不要默认输出过多原始字段。
3. 长文本默认截断。
4. 高风险和不确定性必须醒目。

## 12.2 JSON 输出要求

1. 字段顺序稳定。
2. 不混入展示文案。
3. 所有时间字段统一格式。

## 13. 缓存策略

## 13.1 搜索缓存

1. 相同关键词和筛选条件可复用最近一次快照。
2. 过期时间可配置。

## 13.2 商品缓存

1. 单商品抓取结果缓存到 `items_cache`。
2. `assess` 和 `compare` 优先使用缓存。

## 13.3 评估缓存

1. 相同商品在缓存有效期内可复用 assessment。
2. 规则版本变化时评估缓存失效。

## 14. 错误处理设计

## 14.1 错误分类

1. 参数错误
2. 接入错误
3. 解析错误
4. 样本不足
5. 数据库存储错误

## 14.2 错误传播原则

1. adapter 抛出领域错误，不直接输出终端文案。
2. command 层负责映射退出码。
3. renderer 不负责吞错。

## 15. 降级策略

## 15.1 接入降级

1. 搜索失败时提示用户改用手工链接导入。
2. 单商品接口失败时尝试读取缓存。
3. compare 优先复用 shortlist 和 assessments。

## 15.2 字段降级

1. 某个字段无法提取时置为 `unknown`。
2. 不因单字段失败中断整条评估流程。
3. 用 `uncertaintyFlags` 表达影响。

## 16. 测试策略

## 16.1 单元测试

重点覆盖：

1. 手机字段标准化
2. 价格区间判断
3. 风险规则命中
4. 推荐结论生成
5. 不确定性标记

## 16.2 集成测试

重点覆盖：

1. `pick` 核心链路
2. `assess` 核心链路
3. `compare` 差异输出
4. watch 运行和 diff 生成

## 16.3 快照测试

建议对终端渲染输出做快照测试，避免首屏格式频繁退化。

## 17. 开发阶段建议

## 17.1 第一阶段

1. CLI 骨架
2. 配置与日志
3. SQLite 和 schema
4. `search/item/pick/assess/compare`

## 17.2 第二阶段

1. shortlist
2. watchlist
3. export
4. report

## 17.3 第三阶段

1. 规则增强
2. 预设能力
3. 体验优化

## 18. 实现优先级

如果只按“尽快跑通买家价值”排序，建议：

1. `search`
2. `normalizers`
3. `rules`
4. `pick`
5. `assess`
6. `compare`
7. `shortlist`
8. `watch`
9. `export`

## 19. 架构约束

1. rules 层必须保持纯函数优先。
2. commands 层不得直接依赖数据库表实现。
3. renderers 不得回写数据库。
4. adapters 不得直接输出业务结论。
5. 任何推荐结论必须由 rules / services 产出。

## 20. 结论

首版架构的关键不是“大而全”，而是把下面三件事隔离清楚：

1. 外部数据怎么拿
2. 商品信息怎么标准化
3. 推荐结论怎么生成

只要这三层边界清晰，后续无论是换接入方式、扩品类还是增强规则，成本都可控。
