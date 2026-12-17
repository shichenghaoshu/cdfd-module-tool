# 基于CDFD的规格说明框架构建

[在线工具](https://shichenghaoshu.github.io/cdfd-module-tool/) · [分层 XML 示例](student-hierarchy.xml)

展开「结构与分层检查」，点「分层示例」查看正常的两层模型。点「错误示例」会同时显示查询结果类型冲突和子图写权限越界。选择模块后可在画布打开对应图。检查区的 XML 独立保存，画布导出只包含当前图。修改子图后需将导出的 cdfd 替换到项目中再检查。

- 本项目的 XML 约定使用 `data-store` 声明存储，`store-flow` 表示访问。存储指向过程是 rd，过程指向存储是 wr。仍可导入旧 store/access。存储访问在 SOFL 中对应 ext，不进入普通输入输出端口。
- 连线时可选控制流，虚线的类型固定为 sign。程序检查信号声明及边界匹配，不模拟时序、死锁或谓词执行。
- cdfd-project 包含多张 cdfd，父过程通过 decomposes 指向子图模块名。检查器逐层核对同名边界流的方向、类型和种类，比较继承存储与汇总权限，检查引用缺失和递归分解。未提供显式映射的 draw.io 多页文件仅逐页解析。
- 单图可点击「载入当前图」核对存储、信号、重复连线及孤立过程。语法或端点错误会中止解析。结构检查不证明业务正确性。

## 学生信息管理实训

在 index.html 中点击「学生信息管理」，查看三个过程及七条数据流。先尝试填写前后置条件，再导入 [StudentInformationSystem.sofl](StudentInformationSystem.sofl) 对照完整示例。导入会替换当前填写内容，需保留草稿时请先导出。

- 新增要求学号未占用且档案数少于 1000，更新和删除要求学号已存在。查询只有读权限。
- 点击「复制规格」可复制当前预览或编辑中的文本。浏览器拒绝剪贴板访问时会全选文本，可按 Ctrl+C 或 ⌘C。
- 验证方法：在副本中把查询的 `rd student_files` 改为 `wr student_files` 后再导入，应提示访问方式不一致。结构检查不验证谓词的业务语义。

## 原工具使用方法

将整个文件夹放在一起，用浏览器打开 [index.html](index.html)。页面可以离线运行。

1. 选择 `.drawio` 原文件、draw.io 导出的 UTF-8 XML 或 CDFD XML。多页文件可以选择要导入的图页。也可以载入内置示例，或下载 [师生档案系统 draw.io 示例](student-teacher-cdfd.drawio) 再导入。
2. 在左侧图上点击过程框，右侧会显示对应的类型、前置条件和后置条件。也可以通过画布下方的「过程列表」切换。「模块与存储」用于填写全局声明。连接两个过程的同一条数据流共用一个类型。
3. 点击「导出 .sofl」时，页面会显示待填项。点某一项可跳到表单字段。选择「导出含待填项的草稿」可先保存模板。用「编辑文本」修改后，可以通过「返回表单」应用修改。
4. 重新打开工具时，先导入对应的 CDFD，再点「导入 .sofl」恢复和继续填写原来的规格。工具会检查模块名、CDFD 编号、过程、存储读写、端口分组和已知类型。报错带有行号，当前规格会保留。CDFD 中尚未声明的类型可由 .sofl 补充。文本编辑在返回表单和导出时也会进行同样的核对。

「导出图结构 XML」会保存当前图的节点、连线、端口和已填的类型及存储范围。过程的前置条件、后置条件及其他规格正文请用 `.sofl` 保存。导出检查会定位漏填项，完整规格仍需要用课程工具检查语法与语义。

画布使用 `.drawio` 中记录的节点位置和连线路径点绘制 CDFD。对只有结构数据的 XML，页面会自动排列节点。过程左侧的 I1、I2 等表示输入端口，右侧的 O1、O2 等表示输出端口。同一端口的数据流连接到同一个标记。指向标记可查看端口 ID 和数据流。可用「＋」「−」缩放并滚动画布。

## 内置示例

- **师生档案系统**可演示从 CDFD 生成草稿、点图填写和导出。
- **ATM 示例**按教材第 4 章图 4.37 绘制。四个过程都可点击，数据流类型和存储声明参考教材第 105–106 页，前置条件和后置条件留给使用者填写。

教材为 Shaoying Liu 的 *Formal Engineering for Industrial Software Development*，第 4 章 *The Module*。

## 用 draw.io 画图

- 命名过程和数据存储，并给数据流箭头添加标签。常用矩形可表示过程，虚线边框可表示外部参与者，圆柱形可表示数据存储。显示名中的空格转换为下划线，SOFL 名称须以英文字母开头。
- 图中标为虚线的数据流会生成 `sign`。存储指向过程表示读，过程指向存储或双向箭头表示可写。
- 可以在 draw.io 的「编辑数据」中给图元添加 `cdfdKind`（`process`、`store`、`actor` 或 `ignore`）。没有标注的非连接图形会被当作排版元素。若几个箭头落在同一个 SOFL 端口上，可在连线中设置相同的 `cdfdInPort` 或 `cdfdOutPort`。示例图中的 `request` 和 `request_data` 使用的是同一个输入端口。
- 进阶属性可沿用示例中的 `cdfdType`、`cdfdScope`（`local`、`external`、`existing`）、`cdfdAccess`（`rd`、`wr`）和 `cdfdSignal`（`1` 或 `0`）。图页名为 `CDFD_1` 等格式时可作为行为编号，也可以导入后在表单中修改。压缩图页使用浏览器的解压接口，旧版浏览器可改用 draw.io 导出的未压缩 XML。

## CDFD XML

```xml
<?xml version="1.0" encoding="UTF-8"?>
<cdfd module="STUDENT_LOOKUP" behavior="CDFD_1">
  <actor id="student" name="Student"/>
  <process id="query" name="Query_Student">
    <input-port id="lookup"/>
    <output-port id="result"/>
  </process>
  <data-store id="records" name="student_file" scope="existing"/>
  <flow from="student" to="query" name="student_id" in-port="lookup" type="string"/>
  <flow from="student" to="query" name="class_id" in-port="lookup" type="string"/>
  <flow from="query" to="student" name="student_info" out-port="result"/>
  <store-flow from="records" to="query" mode="rd"/>
</cdfd>
```

- 三种节点共用一套互不重复的 `id`。数据流至少有一端连接过程，跨出图边界的那一端可省略。
- `in-port` 引用目标过程的 `<input-port>`，`out-port` 引用源过程的 `<output-port>`。ID 在所属过程和方向内唯一。示例中两条输入流都引用 `lookup`，所以 SOFL 中用逗号连接。两个不同端口在 SOFL 中用 `|` 分隔。
- 如果过程为某一方向声明了端口，该方向的连接需要引用已声明的端口，每个端口至少连接一条数据流。旧 XML 若没有端口声明，工具仍识别已有的 `in-port` 和 `out-port`。缺少这些属性时，同一过程同一方向的不同流名各占一个端口，同名分支共用端口。导出图结构 XML 会补齐端口声明及引用。
- `kind="signal"` 表示控制信号。`scope="local"` 会生成 `Init` 规格。未提供的数据类型和存储范围可以在表单中补填。

