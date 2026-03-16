# 闲鱼买家 CLI 命令设计文档

## 1. 文档目标

本文档定义买家侧 CLI 的命令结构、参数、默认行为、输出格式和错误码约定，作为实现和测试的直接依据。

## 2. 设计原则

1. 常用命令控制在两层以内。
2. 默认输出对人可读。
3. `--json` 输出稳定，便于脚本消费。
4. 默认行为优先服务“快速决策”，不追求一次展示所有数据。
5. 不确定时明确输出，不隐藏不确定性。

## 3. 全局约定

## 3.1 命令入口

```bash
xianyu <command> [subcommand] [options]
```

## 3.2 全局选项

所有命令应支持以下全局选项：

```bash
--json           输出 JSON
--debug          输出调试日志
--quiet          仅输出核心结果
--config <path>  指定配置文件
--profile <name> 指定配置 profile
```

## 3.3 输出模式

1. 默认模式：面向人阅读，强调结论和理由。
2. JSON 模式：字段稳定，不带装饰文本。
3. Quiet 模式：只保留核心结论，适合脚本串联。

## 3.4 默认退出码

1. `0`：成功
2. `1`：通用失败
3. `2`：参数错误
4. `3`：数据接入失败
5. `4`：解析失败
6. `5`：样本不足或无法可靠判断

## 4. 顶层命令

```bash
xianyu init
xianyu status
xianyu config set <key> <value>

xianyu search <keyword>
xianyu item <itemId|url>
xianyu pick <keyword>
xianyu assess <itemId|url>
xianyu compare <itemId|url> <itemId|url> [...]

xianyu save <itemId|url>
xianyu shortlist list
xianyu shortlist note <itemId> <note>
xianyu shortlist remove <itemId>

xianyu watch add <keyword>
xianyu watch list
xianyu watch run
xianyu watch diff <watchId>
xianyu watch remove <watchId>

xianyu report price <keyword>
xianyu export search
xianyu export assess <itemId|url>
xianyu export checklist <itemId|url>
```

## 5. `init`

## 5.1 作用

初始化本地配置、缓存目录、导出目录和数据库。

## 5.2 用法

```bash
xianyu init
xianyu init --force
```

## 5.3 选项

```bash
--force   覆盖已有基础配置
```

## 5.4 默认输出

1. 配置目录
2. 缓存目录
3. 导出目录
4. 初始化状态

## 5.5 错误码

1. `E_INIT_ALREADY_EXISTS`
2. `E_INIT_WRITE_FAILED`

## 6. `status`

## 6.1 作用

查看当前配置、缓存状态和最近一次运行摘要。

## 6.2 用法

```bash
xianyu status
```

## 6.3 默认输出

1. 当前 profile
2. 配置文件路径
3. 缓存状态
4. shortlist 条目数
5. watchlist 条目数

## 7. `config set`

## 7.1 作用

设置配置项。

## 7.2 用法

```bash
xianyu config set output.format json
xianyu config set export.dir ./exports
```

## 7.3 首版建议支持的 key

1. `output.format`
2. `export.dir`
3. `default.limit`
4. `default.phone_brand`
5. `watch.concurrent`

## 8. `search`

## 8.1 作用

根据关键词搜索商品，返回结构化结果。

## 8.2 用法

```bash
xianyu search "iPhone 15"
xianyu search "iPhone 15" --min-price 3000 --max-price 4500 --limit 30
xianyu search "iPhone 15 Pro" --sort latest --json
```

## 8.3 参数

1. `<keyword>`：必填

## 8.4 选项

```bash
--min-price <number>    最低价格
--max-price <number>    最高价格
--limit <number>        返回数量，默认 20
--sort <mode>           排序方式：relevance|latest|price-asc|price-desc
--phone                 使用手机品类预设
--from-cache            优先读取缓存
```

## 8.5 默认行为

1. 默认返回前 20 条。
2. 默认按相关性排序。
3. 如果指定 `--phone`，优先启用手机关键词标准化。

## 8.6 默认输出字段

1. 序号
2. itemId
3. 标题摘要
4. 价格
5. 发布时间
6. 卖家名称
7. 图片数

## 8.7 JSON 输出字段

1. `keyword`
2. `items[]`
3. `items[].itemId`
4. `items[].title`
5. `items[].price`
6. `items[].publishTime`
7. `items[].sellerName`
8. `items[].imageCount`
9. `items[].url`

## 8.8 错误码

1. `E_SEARCH_KEYWORD_EMPTY`
2. `E_SEARCH_FETCH_FAILED`
3. `E_SEARCH_PARSE_FAILED`

## 9. `item`

## 9.1 作用

查看单个商品详情，不做完整评估。

## 9.2 用法

```bash
xianyu item 1234567890
xianyu item "https://..."
```

## 9.3 参数

1. `<itemId|url>`：必填

## 9.4 默认输出

1. 标题
2. 价格
3. 发布时间
4. 卖家名称
5. 描述摘要
6. 图片数
7. 已提取的标准化字段

## 9.5 错误码

1. `E_ITEM_NOT_FOUND`
2. `E_ITEM_FETCH_FAILED`
3. `E_ITEM_PARSE_FAILED`

## 10. `pick`

## 10.1 作用

在搜索结果基础上返回“值得继续查看”的候选列表。

## 10.2 用法

```bash
xianyu pick "iPhone 15" --budget 4500
xianyu pick "iPhone 15 Pro 256G" --budget 5200 --top 10
xianyu pick "iPhone 15" --min-price 3500 --max-price 4800 --json
```

## 10.3 参数

1. `<keyword>`：必填

## 10.4 选项

```bash
--budget <number>       预算上限
--min-price <number>    最低价格
--max-price <number>    最高价格
--top <number>          返回候选数，默认 10
--sort <mode>           best|safe|cheap
--phone                 使用手机规则
--from-cache            优先读取缓存
```

## 10.5 默认行为

1. 默认返回 Top 10。
2. 默认排序为 `best`。
3. 默认输出结论和理由，不输出完整原始字段。
4. 样本不足时输出“不确定”，但仍可给出观察建议。

## 10.6 默认输出字段

1. 排名
2. 标题摘要
3. 当前价格
4. 价格判断
5. 风险概览
6. 推荐结论
7. 一句话理由

## 10.7 JSON 输出字段

1. `keyword`
2. `sampleSize`
3. `referencePriceRange`
4. `items[]`
5. `items[].itemId`
6. `items[].price`
7. `items[].priceLevel`
8. `items[].riskFlags`
9. `items[].recommendation`
10. `items[].reasonSummary`
11. `items[].uncertaintyFlags`

## 10.8 错误码

1. `E_PICK_FETCH_FAILED`
2. `E_PICK_PARSE_FAILED`
3. `E_PICK_BASELINE_WEAK`

## 11. `assess`

## 11.1 作用

对单个商品进行价格、风险和追问清单评估。

## 11.2 用法

```bash
xianyu assess 1234567890
xianyu assess "https://..."
```

## 11.3 参数

1. `<itemId|url>`：必填

## 11.4 选项

```bash
--phone            使用手机规则
--from-cache       优先读取缓存
--include-samples  输出样本基线详情
```

## 11.5 默认行为

1. 默认输出 6 个区块。
2. 默认优先展示结论和主要风险。
3. 样本不足时不输出强价格判断。

## 11.6 默认输出区块

1. 商品摘要
2. 价格判断
3. 风险信号
4. 缺失信息
5. 建议追问
6. 最终结论

## 11.7 JSON 输出字段

1. `itemId`
2. `price`
3. `priceLevel`
4. `sampleSize`
5. `referencePriceRange`
6. `riskFlags`
7. `missingFields`
8. `questionChecklist`
9. `recommendation`
10. `reasonSummary`
11. `uncertaintyFlags`

## 11.8 错误码

1. `E_ASSESS_FETCH_FAILED`
2. `E_ASSESS_PARSE_FAILED`
3. `E_ASSESS_SAMPLE_LOW`

## 12. `compare`

## 12.1 作用

对多个商品做横向对比并输出推荐顺序。

## 12.2 用法

```bash
xianyu compare 111 222
xianyu compare 111 222 333
xianyu compare "https://a" "https://b"
```

## 12.3 参数

1. `<itemId|url>...`：至少 2 个，最多 5 个

## 12.4 选项

```bash
--phone            使用手机规则
--from-shortlist   从已保存候选补充缓存字段
```

## 12.5 默认行为

1. 优先展示差异项。
2. 默认输出首选、备选和淘汰建议。
3. 某个字段解析失败不阻塞其他字段对比。

## 12.6 默认输出区块

1. 候选摘要
2. 关键差异项
3. 风险对比
4. 推荐顺序
5. 淘汰理由

## 12.7 JSON 输出字段

1. `items[]`
2. `items[].itemId`
3. `items[].normalizedFields`
4. `items[].riskFlags`
5. `items[].recommendation`
6. `ranking[]`
7. `differenceHighlights[]`

## 12.8 错误码

1. `E_COMPARE_TOO_FEW_ITEMS`
2. `E_COMPARE_TOO_MANY_ITEMS`
3. `E_COMPARE_FETCH_FAILED`

## 13. `save`

## 13.1 作用

把某个候选加入 shortlist。

## 13.2 用法

```bash
xianyu save 1234567890
xianyu save "https://..."
```

## 13.3 默认输出

1. 保存状态
2. itemId
3. shortlist 当前总数

## 13.4 错误码

1. `E_SAVE_ALREADY_EXISTS`
2. `E_SAVE_FAILED`

## 14. `shortlist list`

## 14.1 作用

查看已保存候选。

## 14.2 用法

```bash
xianyu shortlist list
xianyu shortlist list --status pending
```

## 14.3 选项

```bash
--status <value>   pending|contacted|rejected
```

## 14.4 默认输出

1. itemId
2. 标题摘要
3. 保存时间
4. 状态
5. 备注

## 15. `shortlist note`

## 15.1 作用

给 shortlist 条目添加或更新备注。

## 15.2 用法

```bash
xianyu shortlist note 1234567890 "电池健康待确认"
```

## 15.3 错误码

1. `E_SHORTLIST_NOT_FOUND`
2. `E_SHORTLIST_NOTE_EMPTY`

## 16. `shortlist remove`

## 16.1 作用

移除 shortlist 条目。

## 16.2 用法

```bash
xianyu shortlist remove 1234567890
```

## 17. `watch add`

## 17.1 作用

创建关键词监控任务。

## 17.2 用法

```bash
xianyu watch add "iPhone 15" --max-price 4500
xianyu watch add "iPhone 15 Pro 256G" --min-price 4500 --max-price 5500
```

## 17.3 参数

1. `<keyword>`：必填

## 17.4 选项

```bash
--min-price <number>
--max-price <number>
--limit <number>        默认 30
--name <string>         自定义任务名
```

## 17.5 错误码

1. `E_WATCH_ADD_FAILED`
2. `E_WATCH_DUPLICATED`

## 18. `watch list`

## 18.1 作用

查看监控任务列表。

## 18.2 默认输出

1. watchId
2. 名称
3. 关键词
4. 最近运行时间
5. 最近差异摘要

## 19. `watch run`

## 19.1 作用

执行全部或指定监控任务刷新。

## 19.2 用法

```bash
xianyu watch run
xianyu watch run --id 3
```

## 19.3 选项

```bash
--id <number>    仅运行指定 watchId
```

## 19.4 默认输出

1. 运行任务数
2. 新增条目数
3. 降价条目数
4. 疑似优质候选数

## 20. `watch diff`

## 20.1 作用

查看指定 watch 任务最近一次差异。

## 20.2 用法

```bash
xianyu watch diff 3
```

## 20.3 默认输出

1. 新上架
2. 降价
3. 已消失条目
4. 重点关注候选

## 21. `watch remove`

## 21.1 作用

删除监控任务。

## 21.2 用法

```bash
xianyu watch remove 3
```

## 22. `report price`

## 22.1 作用

输出指定关键词的价格摘要。

## 22.2 用法

```bash
xianyu report price "iPhone 15"
```

## 22.3 默认输出

1. 样本数
2. 中位数
3. 参考区间
4. 最低价
5. 最高价

## 23. `export search`

## 23.1 作用

导出搜索结果。

## 23.2 用法

```bash
xianyu export search --keyword "iPhone 15" --format csv
```

## 23.3 选项

```bash
--keyword <string>      必填
--format <value>        csv|json|md
--out <path>            输出路径
```

## 24. `export assess`

## 24.1 作用

导出单商品评估结果。

## 24.2 用法

```bash
xianyu export assess 1234567890 --format json
```

## 24.3 选项

```bash
--format <value>        json|md
--out <path>            输出路径
```

## 25. `export checklist`

## 25.1 作用

导出联系前追问清单或线下验货清单。

## 25.2 用法

```bash
xianyu export checklist 1234567890 --format md
```

## 25.3 选项

```bash
--type <value>          ask|inspect，默认 ask
--format <value>        md|json
--out <path>            输出路径
```

## 26. 错误码规范

## 26.1 格式

统一格式：

```text
E_<DOMAIN>_<DETAIL>
```

示例：

1. `E_SEARCH_FETCH_FAILED`
2. `E_ASSESS_SAMPLE_LOW`
3. `E_COMPARE_TOO_FEW_ITEMS`

## 26.2 错误输出结构

JSON 模式下建议统一为：

```json
{
  "error": {
    "code": "E_ASSESS_SAMPLE_LOW",
    "message": "可比样本不足，无法可靠判断价格",
    "hint": "请扩大关键词范围，或改用 compare 查看多个候选"
  }
}
```

## 27. 默认输出示例

## 27.1 `pick`

```text
#1 iPhone 15 128G 黑色
价格：4399
价格判断：偏低
风险：高风险 1，中风险 1
建议：优先联系
理由：价格低于参考区间，容量明确，描述较完整
```

## 27.2 `assess`

```text
结论：继续观察

价格判断
- 当前价格：4599
- 参考区间：4500 - 5000
- 样本数：16
- 判断：合理（样本偏少）

风险信号
- 电池健康未披露
- 维修史未披露

建议追问
- 电池健康多少？
- 是否拆修或换过屏？
```

## 27.3 `compare`

```text
首选：候选 B
备选：候选 A
淘汰：候选 C

关键差异
- 候选 B 电池健康已披露，A 未披露
- 候选 B 价格仅高 100，但维修史更清晰
- 候选 C 价格最低，但信息冲突
```

## 28. 开发优先级建议

## 28.1 M0 必做

1. `init`
2. `search`
3. `item`
4. `pick`
5. `assess`
6. `compare`

## 28.2 M1 必做

1. `save`
2. `shortlist list`
3. `shortlist note`
4. `watch add/list/run/diff`
5. `report price`
6. `export assess`
7. `export checklist`
