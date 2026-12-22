# 辐照测试载板学习笔记

从一颗 AT89S52-24AU 开始，记录怎样用 OpenPE 生成最小系统和布线，再用 KiCad 检查。这里公开电路、设计脚本和遇到的问题，方便读者自己复现，也方便后续按证据检索工程经验。

**当前进度**　Rev A 已完成数字设计检查。母板定义、实物上电和辐照验证待完成。板框和避让圆均为试验参数。

![AT89S52 的 KiCad 三维渲染，芯片居中，接口和复位电路在外围](AT89S52-Layout/reports/Perspective.png)

| 我想做什么 | 从这里开始 |
|---|---|
| 先读一次完整复盘 | [学习日志](journal/README.md) |
| 检查原理图、封装与接线 | [最小系统](AT89S52-Min/README.md) · [原理图 PDF](AT89S52-Min/reports/AT89S52-Min.pdf) · [BOM](AT89S52-Min/reports/BOM.csv) |
| 打开板子或检查避让 | [布局与电气说明](AT89S52-Layout/README.md) · [布线图](AT89S52-Layout/reports/Layout.png) · [STEP](AT89S52-Layout/reports/AT89S52.step) |
| 学会复现和核对结果 | [复现指南](REPRODUCE.md) · [KiCad 检查报告](AT89S52-Layout/reports/saved-board.rpt) |
| 按问题查经验，或给数字身份导入 | [知识库](knowledge/README.md) · [JSONL](knowledge/memory.jsonl) |

只看设计时，下载完整仓库，用 KiCad 10 打开 `AT89S52-Layout/design/AT89S52-Min.kicad_pro`。保留同目录中的本地符号库和库表，3D 预览需要安装 KiCad 模型库。

下一轮重点是拿到母板的引脚方向、电平与断电状态，确认束斑和入射角，再对样板测供电波形、电流基线和复位时序。每轮把证据和未决项一起写入[日志模板](journal/template.md)。

**资料来源**　[Microchip AT89S52 手册](https://ww1.microchip.com/downloads/en/DeviceDoc/doc1919.pdf)提供引脚和时序依据。[OpenPE](https://github.com/Open-Power-Electronics/OpenPE/tree/90c4539586e493ea03326ce7f083a6ac79a86280) 独立安装。工程使用 [KiCad 元件库](https://www.kicad.org/libraries/license/)的符号、封装及模型，第三方内容遵循各自许可。
