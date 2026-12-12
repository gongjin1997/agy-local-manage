<h1 align="center">
  <img src="src/console/icon.svg" alt="" width="56" valign="middle" />
  &nbsp;agy 控制台
</h1>

<p align="center">
  agy 命令行的本地管理台：账号与额度、进程与会话、用量与费用，在一个浏览器页面里管理。<br />
  只用 Node.js 自带模块，不用安装依赖；默认只在本机访问。
</p>

<p align="center">
  <a href="#快速开始"><ins>快速开始</ins></a>
  &nbsp;·&nbsp;
  <a href="#常见操作"><ins>常见操作</ins></a>
  &nbsp;·&nbsp;
  <a href="#数据与隐私"><ins>数据与隐私</ins></a>
</p>

<p align="center">
  <img src="docs/images/home.webp" alt="总览：当前账号额度看板、切换建议、正在运行的 agy、最近会话和用量概览" width="960" />
</p>

## 它解决什么问题

- **额度快用完了**：看每个账号 Gemini 和 Claude/GPT 两个额度池的 5 小时、7 天余量，切到额度充足的账号，也可以让它自动切换。
- **agy 卡住了**：进程页标出「可能卡住」「额度用尽」「出错」，可以直接停止；停止前记下会话，换号后在新终端或后台接着做。
- **想知道用了多少、跑得快不快**：结合会话记录与 agy 会话库，按天、模型、账号和每次请求统计 Token、首字等待、生成速度、API 参考费用和缓存节省。

## 核心功能

<table>
<tr>
<td width="46%" valign="middle">

### 额度看板与切换账号

当前账号的两个额度池各有 5 小时和 7 天两个窗口，竖线标出窗口剩余的时间，额度条超过竖线说明宽裕，没到说明用得偏快。所有已保存账号按剩余额度排序，额度不够时顶部给出建议切换的账号。切换时如果有 agy 在运行，可以先停止、切换后接着做，也可以等它们自己退出再切换。

</td>
<td width="54%">
  <img src="docs/images/accounts.webp" alt="账号页：当前账号额度看板、切换建议和四个示例账号的余量对比" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 进程：卡住、额度用尽时停止和接着做

列出本机所有 agy 进程和它们对应的会话，显示正在执行的命令、最后活动时间、模型、上下文占比和生成速度。额度用尽的进程可以「换号继续」：停止它，切到额度充足的账号，再接着原来的会话做。停止的会话进入「待续跑」，随时在新终端打开或在后台发送一句话让它继续。

</td>
<td width="54%">
  <img src="docs/images/processes.webp" alt="进程页：额度用尽、可能卡住、运行中、等待输入和命令五类 agy 进程" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 会话面板与模型上下文

每个会话分「步骤」「请求」「文件」「命令」四页：最近的对话和工具调用、本会话每次请求的速度与耗时点图、读过和改过的文件（含增删行数）、执行过的命令（含退出码、耗时和输出，失败的可以单独筛出来）。右侧是上下文用量曲线和压缩记录、时间花在哪（等首字、生成、工具）、Token 构成和参考费用。命令行里的令牌和密码会先打码再显示。

</td>
<td width="54%">
  <img src="docs/images/session.webp" alt="会话详情：命令列表、展开的失败输出、上下文曲线、耗时构成与 Token 构成" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 趋势、生成速度与首字等待

按时间范围查看每天（或每小时）的 Token 堆叠面积图，支持切换参考费用或请求数并用虚线标出日均；下方并排展示生成速度与首字等待的中位数趋势，以及一天中时段和一周七天的分布。总览页也内嵌了近 30 天趋势与近 7 天响应摘要。首字、生成时间和缺失的模型名由管理台只读读取 agy 会话库自动补全。

</td>
<td width="54%">
  <img src="docs/images/usage-trend.webp" alt="用量页趋势视图：近 30 天 Token 堆叠面积图、生成速度与首字等待中位数趋势" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 按模型统计、速度对比与费用参考

按模型拆分新输入、缓存读取和输出，给出缓存命中率、首字等待、单次耗时和生成速度，按公开 API 价格换算参考费用和缓存节省，并和套餐月费对照（只作参考，不代表实际扣费）。下方提供**速度对比**，可在输出速度、首字延迟、总耗时以及中位数/均值之间切换，标出最快模型与其他模型的差距。

</td>
<td width="54%">
  <img src="docs/images/usage-models.webp" alt="用量页按模型统计：各模型 Token、首字、耗时、生成速度、参考费用与速度对比" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 每次请求与分布点图

逐条查看所选时间范围内的模型请求，列出所属会话、模型、输入与缓存命中、输出、首字、耗时、生成速度和参考费用，并可按模型筛选。上方展示全量筛选汇总，点图按请求先后画出速度、首字、耗时、费用或命中率分布，并在左侧纵轴标出中位数。

</td>
<td width="54%">
  <img src="docs/images/usage-requests.webp" alt="用量页每次请求：全量汇总、左侧中位数标注的分布点图与请求明细表" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 月度趋势可视化

月度脉冲波形、月度周际山脊与月相刻盘三种视图：每天的起伏、每周的分布和整月的节奏，附带月底预计和有使用的天数。

</td>
<td width="54%">
  <img src="docs/images/usage-month.webp" alt="用量页月度视图：每日脉冲、周际山脊和月相刻盘" width="100%" />
</td>
</tr>
<tr>
<td width="46%" valign="middle">

### 设置：上下文预算、代理与诊断

直接修改 agy 的默认模型、执行模式和上下文窗口；按模型设置上下文预算和快满时的提醒；给管理台启动的 agy 设置代理并测试连接；定时刷新额度、自动切换、续跑提示词、热力图配色；诊断页一键生成可复制的报告（邮箱打码，主目录显示为 `~`）。

</td>
<td width="54%">
  <img src="docs/images/settings.webp" alt="设置页：agy 默认模型、执行模式、上下文窗口与按模型预算" width="100%" />
</td>
</tr>
</table>

## 快速开始

需要 Node.js 22.4 或更高版本，并且已经安装 agy（终端里能运行 `agy`）。要看到首字时间、生成速度和完整的模型名，需要 Node.js 22.13 或更高版本。

```sh
git clone https://github.com/gongjin1997/agy-local-manage.git
cd agy-local-manage
node cli.js console
```

管理台在后台启动并打开浏览器，关闭终端也不影响使用。终端里会打印「带密钥」的地址：新的浏览器或其他设备用它打开一次，之后 30 天内直接打开本机地址即可。

| 命令 | 作用 |
| :--- | :--- |
| `node cli.js console` | 在后台启动并打开浏览器；已经在运行时直接打开 |
| `node cli.js console status` | 查看地址、PID、运行时长和日志位置（加 `--json` 输出 JSON） |
| `node cli.js console stop` | 停止管理台 |
| `node cli.js console restart` | 重启，可以同时换 `--host` / `--port` |
| `node cli.js console key` | 显示访问密钥；加 `--rotate` 换一个新密钥，旧的登录全部失效 |
| `node cli.js console sessiondb` | 检查本机 agy 会话库表结构、字段覆盖率和步骤号匹配率（支持 `--limit N`、`--json`） |
| `node cli.js install-cli` | 终端适配：agy 的窗口标题和状态行显示当前会话的上下文用量（`restore-cli` 还原） |

常用选项：`--port <端口>`（默认 15678，被占用时往后找）、`--no-open`（不打开浏览器）、`--foreground`（前台运行，Ctrl+C 停止）、`--cli-dir <目录>`（agy 数据目录，默认 `~/.gemini/antigravity-cli`）。

## 常见操作

- **切换账号**：账号页点「切换」，或者按总览上的建议切换。「添加账号」会打开 agy 的登录流程，登录后自动保存。设置 → 账号与额度里可以打开自动切换：当前额度池低于设定值时，切到剩余最多的账号。
- **进程卡住怎么停**：进程页里超过设定时间（设置 → 续跑与卡住）没有新进展的 agy 会标成「可能卡住」。点「停止」会结束它和它启动的子进程；停不下来时在「更多」里选「强制结束」。
- **怎么让任务接着做**：停止后的会话在「待续跑」里。「新终端打开」会在原来的文件夹里运行 `agy --conversation <会话>`；「后台发送」会把你填的话（不填就用续跑提示词）发给这个会话，输出可以在管理台里看。额度用尽时用「换号继续」，一步完成停止、切换和续跑。
- **在手机或其他电脑上看**：`node cli.js console restart --host 0.0.0.0`，然后用终端打印的局域网地址（带密钥）打开。
- **首字和速度是空的怎么办**：首字等待、生成速度以及会话记录里缺失的模型名来自 agy 的 SQLite 会话库（需要 Node.js 22.13 或更高版本）。如果页面上这些数字为空，先在「设置 → 诊断」看第 7 项「会话库（首字与速度）」的匹配率和提示，再运行 `node cli.js console sessiondb` 检查会话库是否可读、字段和步骤号是否匹配。
- **快捷键**：数字键 `1`–`7` 切换页面，`N` 新建任务，`[` 收起或展开侧栏，`Esc` 关闭弹窗。

## 数据与隐私

- 管理台读取 agy 数据目录（默认 `~/.gemini/antigravity-cli`）里的会话记录、会话库（只读）和设置。额度通过 `agy usage --json` 读取，登录和切换用 agy 自己的命令和凭据文件。
- 管理台自己的数据（已保存账号、设置、活动日志、访问密钥）放在状态目录：Windows 是 `%LOCALAPPDATA%\AntigravityContextMeter`，macOS 是 `~/Library/Application Support/AntigravityContextMeter`，Linux 是 `~/.local/state/AntigravityContextMeter`。凭据和密钥文件只有当前用户能读。
- 默认只监听 `127.0.0.1`，打开页面需要访问密钥。代理密码只保存在本机，页面上只显示打码后的地址。
- 管理台不上传数据。只有在设置里点「测试连接」时，才会连接 agy 用到的几个 Google 服务。
- 参考费用按各模型公开的 API 价格估算，订阅套餐不按这个收费。

## 和桌面版的关系

仓库现在只包含 agy 命令行管理台。Antigravity 桌面客户端的补丁（顶栏胶囊、输入框流光、花瓣菜单、下一句预测、分支到新聊天、界面汉化、上下文解锁等）依赖桌面客户端的界面，命令行里没有对应的地方，合并时从 main 删掉了。最后一个包含它们的版本是提交 `6c9b52b`，需要时用 `git checkout 6c9b52b` 取用。设计说明见 [DESIGN.md](DESIGN.md)。

## 开发

- 页面源码在 `src/console/`，改完运行 `npm run build:console` 生成 `meter-cli-management-view.js`，并和源码一起提交。
- 服务端模块的分工见 [AGENTS.md](AGENTS.md)。
- 运行 `npm run demo` 可在临时目录启动离线示例数据控制台，不读写本机 agy 目录；重新生成文档截图可运行 `node scripts/demo/screenshots.js`（需自行准备 Playwright）。
- `npm test` 检查页面构建是否最新、运行全部测试并检查文案。测试使用临时目录，不会读写你的 agy 数据。

## 许可

[MIT](LICENSE)。第三方声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，贡献者见 [CONTRIBUTORS.md](CONTRIBUTORS.md)。
