# AT89S52-24AU 辐照载板 · Rev A 布局试验

打开 [KiCad 工程](design/AT89S52-Min.kicad_pro) 或 [PCB](design/AT89S52-Min.kicad_pcb)。[原理图](reports/AT89S52-Min.pdf) 与 [BOM](reports/BOM.csv) 沿用最小系统 Rev A。现阶段用于台架与自动化流程评审，待母板定义、辐照条件和电气实测确认后再定版。

[顶层布线图](reports/Layout.png) · [KiCad 矢量原图](reports/Top.svg) · [3D 斜视图](reports/Perspective.png) · [俯视图](reports/Top3D.png) · [STEP 装配模型](reports/AT89S52.step)

## 辐照与结构

临时板框 64 × 50 mm，厚 1.6 mm。U1 直焊，板左上角为相对原点时中心在 (32, 25) mm，KiCad 绝对坐标为 (140, 100) mm。STEP 导出使用该中心作 XY 原点。母板接口、固定孔和连接器朝向均待定。J1、J2 和 J3 均为台架接口。

以芯片为圆心，在 User.Drawings 上标出暂定 Ø16 mm 正入射避让圈。两侧小十字为丝印对准参考。脚本根据器件庭院外包矩形检查避让，允许 U1、走线和过孔进入圈内。14 个外围器件均在圆外，最近的 Y1 庭院距中心 9.17 mm，C1 为 9.27 mm。圆边至最近庭院的 1.17 mm 余量还需覆盖束斑边缘和定位误差。立式 HC49 晶振可能遮挡斜入射束流。确定束斑、入射方向、准直器间隙和器件实高后，用 STEP 核对，如有遮挡优先评估低矮晶振并重算负载电容。

## 电气评审

| 项目 | 本版布置 | 下一步验证 |
|---|---|---|
| 回流和供电 | 顶层 76 段走线，内层 1 整面 GND，内层 2 整面 +5 V，底层无走线。11 个电源或地过孔。U1 的 38 脚到 100 nF 的 C1 电源焊盘沿线约 4.59 mm | 在 VCC 脚附近测纹波和启动压降，校核去耦及电源线阻抗 |
| 晶振 | 11.0592 MHz，两条 U1 至 Y1 走线各约 7.18 mm，同层直达，晶体至各自电容再走 4.25 mm | 按实际晶体 CL、寄生和温度确认 27 pF 取值，验证起振与复位释放时间 |
| ISP 和 UART | SCK 约 22.16 mm，MOSI 约 23.60 mm，MISO 约 22.88 mm，均在地平面上方走顶层 | 按外接线缆、驱动和 5 V 电平检查反射、过冲、建立和保持时间。ISP 的 SCK 低于晶振频率的 1/16，即 691.2 kHz，复核 RST 驱动 4.7 µF 时的波形 |
| 隔离和测流 | J1 接外部限流稳压 5 V。J2 的 VREF 直连 5 V，编程器关闭供电。J3 从芯片视角标记收发，接 5 V 兼容电平 | 共地、共电源，未实现独立供电隔离、限流或锁定效应断电保护。确认母板采样点、断电门限与响应时间，排查 ISP 和 UART 反灌。RN1 每路拉低约增加 0.5 mA，测流前记录基线 |

[器件手册](https://ww1.microchip.com/downloads/en/DeviceDoc/doc1919.pdf)可查时钟与串行编程约束。走线长度按焊盘中心之间的铜线中心线统计。未做 SI/PI 仿真、时序签核、打样和辐照测试。

## 自动化与检查

本次调用本机 OpenPE 0.3.0（90c4539）的 TypeScript 核心。脚本指定功能分区、核心锚点、扇出顺序和引导点，根据庭院和圆形避让条件搜索部分器件的位置。OpenPE 从原理图同步封装、分段寻路并校验间距。KiCad 10.0.9 负责网表、填充平面、ERC、DRC、原理图一致性检查和三维导出。换芯片需要调整位号、布局约束和布线顺序。

[首轮 DRC](reports/first-pass.json) 有 11 项封装差异和 77 项原理图一致性问题。导出脚本恢复库图形，并按位号和引脚号同步 84 个逻辑引脚的网络与字段，含 24 个留空脚。沿用 KiCad 项目默认检查设置，最终 [DRC](reports/drc.json) 违规、未连接和原理图一致性问题均为零，[ERC](reports/erc.json) 为零。[布局数据](reports/layout.json) 含坐标、庭院边界、模型和走线路径，单位为 mm。

在副本目录执行 `python automation/rebuild.py --render` 会重新生成并覆盖该副本的 PCB 和 KiCad 导出结果。需要 Python 3、Node 24、同级 OpenPE 源码与已安装的 tsx、KiCad 10.0 及封装和三维库。可通过 --openpe 和 --kicad 调整路径。安装或在 NODE_PATH 中提供 sharp 后，执行 `node automation/preview.cjs` 从 Top.svg 生成配色与图例版 Layout.png。首轮报告、BOM 和原理图 PDF 为本次归档快照。
