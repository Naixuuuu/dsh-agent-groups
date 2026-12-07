# dsh-agent-groups

Per-conversation agent groups for [DeepSeek Harness](https://github.com/deepseek-ai)：给每个对话选择可用的「Agent 组」，编辑每个成员的模型与提示词，并让主 Agent 按组派活。

主 Agent 默认并不认识「待命的组」——它只看得见系统提示词、工具说明和已经创建出来的子 Agent。这个插件把启用组的成员渲染成一段 roster 注入系统提示词，于是主 Agent 知道每个成员是干什么的、什么时候该派谁；派活走专用工具 `team_delegate`，而不是随手起匿名子代理。

## 配套技能：agent-watch（建议一起装）

派活之后最容易踩的坑是**看不见**：子代理到底在推理、还是已经卡住，只看「有没有返回」几乎必然误判。

配上 [dsh-skill-agent-watch](https://github.com/Naixuuuu/dsh-skill-agent-watch) 后，主 Agent 可以直接读 DSH 的会话事件流，看到每个子代理跑到第几步、最后在调什么工具：

`
label/title                  last      steps  events tool     last text
sci-paper/reviewer           05:45:08  10     86     pwsh     我会先对照需求和两份方案…
sci-design/collector         05:44:56  56     644    edit     I'll start by inspecting…
sci-practice/integrator      05:43:02  2      41     glob     Function call requested: read…
`

判读规则：**步数在涨 = 它在推理**；步数不涨且心跳时间不再更新，才算真的停了。	ail <label> 还能逐 step 看到它的思考文本与工具调用参数。

安装：

`powershell
git clone https://github.com/Naixuuuu/dsh-skill-agent-watch "C:\Users\Tomor\.dsh\skills\agent-watch"
# 另需一次性依赖
& "C:\Users\Tomor\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" -m pip install zstandard
`

这个插件的分工是**派活**，那个技能的分工是**盯活**；两个一起用，	eam_delegate 派出去的活儿才不会变成黑箱。

---
## 功能

- **按对话开关组**：对话区顶部（标题栏下面那条）的「Agent 组」按钮，逐组开关；「允许主 Agent 新建子 Agent」总开关；「恢复默认」。
- **组集合**：组可以归到一个集合里，面板里按集合折叠成可展开的菜单，组太多时也好找；集合只是分类，不影响派活。
- **流程**：保存多套流程（步骤 + 负责人 + 任务 + 验收 + 补充要求），每个会话最多选一条；选中后流程作为独立段落注入系统提示词，主 Agent 按顺序派活。补充要求可以写这类硬规则：「资源不可用（欠费）时给用户发邮件告警」。
- **面板在顶部展开**：点开后设置面板就长在按钮下面、对话区最上方，把消息往下挤而不是盖住；再点一次「Agent 组」收起（Esc 或 × 也行）。
- **禁止新建**：总开关关闭后，`team_delegate`、`subagent`、`subagent_fork`、`workflow` 在执行前被 guard 拦截，模型收到明确拒绝理由；roster 换成「本会话禁止新建」。
- **可视化编辑**：组的名称/说明/默认启用；成员的名称、标题、职责、何时派、系统提示词。\n- **模型下拉**：provider / model / effort 不再是手打文本——插件读取当前 profile 的 cordis.patch.yml，把**真实 provider 表**做成下拉；选 provider 后 model 列表自动收窄到该 provider，effort 只列该模型声明的档位。读不到配置时退回自由文本，不会报错。
- **AI 优化提示词**：每个成员一个按钮，开一个可见子会话（提示词工程师，可在子 Agent 目录打开、也能直接对话），跑完把候选文本带回面板，一键替换后保存。
- **队伍说明可预览**：面板里能看到实际注入的 roster 原文并复制。
- 数据存在 `$DSH_PROFILE_DIR/agent-groups.json`，面板底部显示实际路径。

## 安装

### 从 GitHub

**Plugins → 添加插件 → 安装第三方插件**，填：

```
github:Naixuuuu/dsh-agent-groups
```

安装后刷新页面。

### 从本地目录

同上，填本仓库的绝对路径（本地目录安装是链接，不会复制）。

## 使用

1. 新任务里点输入框上方的「Agent 组」。
2. 「本会话」页打开需要的组；需要放手让主 Agent 拆活时保持「允许主 Agent 新建子 Agent」开启。
3. 「编辑定义」页改组成员与提示词，保存后新的派活立即生效（已创建的子 Agent 不受影响）。
4. 想验证主 Agent 到底看到什么，展开底部的「主 Agent 看到的队伍说明（roster）」。

内置示例：开发组（frontend / backend / reviewer）与设计组（interaction / visual），可直接改或删。

## 开发与验证

```sh
node --check client.js
node test/host-smoke.mjs .      # mock Cordis ctx，覆盖 roster/guard/工具/RPC
node test/client-smoke.mjs .    # 假 React 渲染器，覆盖面板交互
```

Host 冒烟 23/23、Client 冒烟 32/32 通过；真实 GUI 中已在输入框上方的 dock 里渲染过面板，真实派活仍待验证（见 `docs/STATUS.md`）。

## 已知限制

- 定义全局一份，会话只决定启用哪些组；会话状态在 JSON 里，fork 会话不带走开关。
- 模型是文本框（provider/model/effort），还不是模型目录下拉；留空继承父会话。
- 顶部按钮是插件自绘的一行，挂在 `conversation.hero.frame` 这个包住滚动区的 hoc 层里（客户端包不对外暴露宿主 primitives，所以没用宿主组件），主题走 `--dsw-alias-*` 变量；面板展开时对话区被往下挤。空白首页（hero）不显示这一行。
- 插件不是沙箱：定义里的 prompt 会进入子 Agent 的系统提示词，按需审查。

## License

MIT
