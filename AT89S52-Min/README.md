# AT89S52-24AU 台架最小系统 Rev A

打开 [OpenPE / KiCad 工程](design/AT89S52-Min.kicad_pro)，或直接看 [KiCad 原理图](reports/AT89S52-Min.pdf) 和 [物料表](reports/BOM.csv)。保留 design 内的本地 DUT 符号库及两个库表。建议先关闭工程，再用另一款编辑器打开。

本版用于验证绘图与电气检查。主机接口、电源通道、FMC 座、测试座引出及安装孔都待定。当前为 44A 直接焊接候选封装，10 × 10 mm、0.8 mm 节距。切换到测试座时要核对座厂的引脚映射和焊盘图。板框、PCB 布线、DRC、仿真与实物上电尚未进行。

|接口|按引脚 1 起的顺序|接线条件|
|---|---|---|
|J1|+5V、GND|台架唯一电源入口，外接稳压限流电源。没有反接或过流保护。|
|J2|+5V 参考、MOSI、MISO、SCK、RST、GND|8051 串行编程，自定义单排 6 针。1 脚直通电源，编程器关闭供电。RST 高有效，5 V 下 RST 高电平至少 3.5 V，SCK 低于 691.2 kHz。|
|J3|TXD、RXD、GND|从 DUT 视角命名，接兼容 5 V 逻辑的串口转接器，收发交叉。避免外设在 DUT 掉电时反灌。|

依据 [Atmel 1919D](https://ww1.microchip.com/downloads/en/DeviceDoc/doc1919.pdf) §2.2、§4、图 16-1、§19–20、§27 与 §39.1。按内部程序存储器运行，EA 接 5 V。VCC 为 38，GND 为 16 和 17，6、28、39 为封装空脚。C1 的 100 nF 放在芯片脚旁，C2 为 4.7 µF。Y1 暂选 11.0592 MHz，方便产生常用串口波特率。两只 27 pF 负载电容在手册 30 ± 10 pF 范围内，定料时按晶体负载及寄生电容复算。R1 与 C5 标称 47 ms，实际有效高电平时间取决于供电斜率、内部下拉及有效电容。需验证晶振起振后复位高电平至少维持两个机器周期，并核实 ISP 驱动 4.7 µF 时的时序。D1 阴极接 RST，阳极接地。RN1 接 5 V，P0 拉低时每路多约 0.5 mA，辐照测流前按测试程序评估这项电流和上拉是否保留。

## 复现本次验证

在本机 PowerShell 执行以下命令，输出保存在 runs 的新时间目录，保留 design 内的手工修改。新生成工程来自脚本和 44A.json，手工改图不会自动同步回脚本。

~~~powershell
Set-Location -LiteralPath .\AT89S52-Min
python .\automation\run.py
~~~

运行依赖本机 Python、Node 24、同级 OpenPE 源码与其已安装的 tsx、KiCad 10.0 及符号封装库。可用 --openpe 和 --kicad 指定路径。pdftoppm 可用时会生成 PNG 预览。生成器使用 OpenPE 0.3.0 的内部库和原生工程读写器，已在 90c4539 验证。全程本地执行，未调用桌面 Agent。升级 OpenPE 后应复验接口。

- [44A 引脚](automation/44A.json)来自前次整理的引脚表，数组第一个名字对应 1 脚。修改电路时分别评审 [绘图逻辑](automation/generate.mjs) 和 [预期接线 PLAN](automation/run.py)。
- [OpenPE ERC](reports/openpe-erc.json) 的 15 项规则均执行，0 项问题。[KiCad 10.0.9 ERC](reports/kicad-erc.json) 默认启用项中 0 错误、0 警告。默认忽略项见报告，未手动豁免。脚本核对了 15 个器件的符号脚号与封装焊盘编号集合。机械尺寸、1 脚方向及最终采购料号仍需人工核实。
- [接线核对](reports/checks.json)中 19 组连接、60 个端点符合预期。KiCad 给 21 个明确不用的脚和 3 个封装空脚各建一个单端网络。OpenPE 把它们保留在 U1 定义内。比较时检查准确的空脚集合，并记录 16 处自动命名或局部前缀差异。验证过负例，在临时副本将 U1 串口收发互换后，KiCad ERC 仍为 0，脚本报 TXD 应连接 U1.7 与 J3.1。正式工程使用正确线序。
- 后续对接时先确认母板真实电平、方向组、断电状态和供电互锁，再把已确认的对接关系加入 PLAN。J1 和 J2 的供电路径需要随之复核。
