# 复现 AT89S52-24AU Rev A

以下命令在 Windows PowerShell 中从仓库根目录执行。先用 Python 3.10 或更高版本检查随仓库保存的证据。这个步骤只使用标准库。

~~~powershell
python tools/check.py
~~~

要重新出图，使用 Node.js 24、KiCad 10.0.9 及其符号、封装和 3D 库。本案例使用 OpenPE 0.3.0 的内部接口，版本固定到本次验证的提交。已有同版本 OpenPE 时可以直接通过 --openpe 指定路径。

~~~powershell
git clone https://github.com/Open-Power-Electronics/OpenPE.git OpenPE
git -C OpenPE checkout --detach 90c4539586e493ea03326ce7f083a6ac79a86280
npm --prefix OpenPE ci
python AT89S52-Min/automation/run.py
~~~

原理图脚本在 AT89S52-Min/runs 下新建一次运行目录，按独立清单核对接线。已有的 PCB 脚本读取 AT89S52-Layout/design 内的原理图副本。如需把新原理图用于布板，先评审并同步设计文件。下面的命令会覆盖当前副本的 PCB、检查报告与渲染结果，建议在新克隆中运行。

~~~powershell
python AT89S52-Layout/automation/rebuild.py --render
~~~

两个命令都支持 --kicad 指定包含 bin 和 share 的 KiCad 安装根目录。若只检查布局可省略 --render。另装 sharp 后可用下列命令把 KiCad 输出的 Top.svg 转成带图例的 Layout.png。

~~~powershell
npm install --prefix AT89S52-Layout/automation --no-save --package-lock=false sharp@0.35.5
node AT89S52-Layout/automation/preview.cjs
~~~

以接线、几何和报告核验结果。每次重新生成的时间戳与对象 ID 可能不同。检查范围见 [原理图复盘](journal/01-schematic.md)和[布局复盘](journal/02-layout.md)。
