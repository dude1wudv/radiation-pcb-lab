# 从案例查经验

每条记录保留一个问题、答案、适用条件和可回查的项目文件。表格里的问题链接到证据，完整条目见 [memory.jsonl](memory.jsonl)。

| 编号 | 状态 | 问题 |
|---|---|---|
| at89s52-a-001 | 已核对 | [ERC 通过后怎样验证 TXD 和 RXD 的方向？](../journal/01-schematic.md) |
| at89s52-a-002 | 已核对 | [为什么两个工具的网络名称不一致？](../AT89S52-Min/automation/run.py) |
| at89s52-a-003 | 已核对 | [为什么零飞线时还要查原理图一致性？](../AT89S52-Layout/reports/first-pass.json) |
| at89s52-a-004 | 设计选择 | [如何让芯片居中并兼顾辐照避让？](../AT89S52-Layout/reports/layout.json) |
| at89s52-a-005 | 已核对 | [OpenPE 在这个案例里自动完成了哪些步骤？](../AT89S52-Layout/automation/layout.mjs) |
| at89s52-a-006 | 估算 | [为什么 P0 口状态会改变台架测流基线？](../AT89S52-Min/reports/BOM.csv) |
| at89s52-a-007 | 设计选择 | [怎样避免编程器和台架电源同时供电？](../AT89S52-Min/reports/checks.json) |
| at89s52-a-008 | 待确认 | [哪些数据需要等到母板和夹具确定后再填？](../AT89S52-Layout/README.md) |

**给数字身份使用**　用 UTF-8 逐行解析，每行一个 JSON 对象。以 project 和 id 作为更新键，另存导入时的 Git 提交号。用 question、answer、scope 和 tags 做检索，展示答案时保留 device、revision、status 和证据来源。sources 以仓库根目录为起点，引用时可拼接 GitHub 的 blob 路径和已记录的提交号。

默认只检索 verified（经设计文件或工具核对）。decision 是该版本的选择，estimate 是带条件的估算，pending 只用于提示待确认问题。项目笔记描述工程经历，不代表任何人的身份、观点或实物试验经历。遇到新证据，在日志记下原因，更新同一编号；新版本或新问题另建编号。

例如有人问“避让圈应该多大”，检索到的记录应回答“Rev A 试排假设半径为 8 mm，实际束斑待确认”。

在仓库根目录执行 `python tools/check.py` 可检查编号、状态、证据和设计报告。
