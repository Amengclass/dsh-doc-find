# @aico/dsh-doc-find

在 dsh 右侧「文档预览」里查找内容。焦点在预览文档里时,`Ctrl+F`(macOS `⌘F`)直接打开文档内查找;焦点在聊天输入框或不在这篇文档里时,`Ctrl+F` 仍然是浏览器自带的页内查找。桌面端与 Web 行为完全一致。预览头部也保留放大镜按钮;另有一个可在快捷键设置里自行指定全局组合的命令,默认不占用任何键。

## 解决什么问题

dsh 的右侧 Sidebar 文档预览(`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`)支持 Markdown、代码、纯文本、PDF、Office/Excel、HTML 和图片。它本身**没有**查找功能,所以:

- 按 `Ctrl+F` 触发的是 Chromium 自带的页面查找:搜的是整个应用 DOM,不区分预览区,也没有“下一个/上一个”在文档内的定位;
- 文本预览是分页读取的,浏览器查找看不到还没加载的页;
- 代码预览的行号、工具栏文字也会被浏览器查找命中。

本插件补上“文档内查找”:高亮全部命中、计数、上下跳转、自动加载后续分页。

## 功能

- 预览头部增加放大镜按钮,点击打开/关闭查找栏;
- **`Ctrl+F` / `⌘F` 是唯一的快捷键,桌面端与 Web 完全一致**:焦点在文档里时打开文档内查找(焦点指:文档内元素获得焦点、文档里有文字选区、或最近一次点击落在文档上);焦点在聊天输入框、左侧栏或其他地方时,`Ctrl+F` 仍然交给浏览器,不会全局劫持;
- 文档内查找同时注册成 dsh 快捷键服务(`ctx.shortcuts`)里的命令 `sidebar.document.find`,出现在键盘参考里,**但没有默认键**:可以按自己的习惯在快捷键设置里给它指定一个全局组合(指定后预览头部的提示会同时显示 `Ctrl+F` 和你的组合);
- 不设默认全局键的原因:桌面端和 Web 要"同一个组合",但 ui-workspace 的 `session.fork` 在桌面端占用 `primary+Alt+F`、在 Web 端占用 `primary+Shift+F`,任何 2 修饰键组合都只能在一边避开它;唯一两边都空的 `Ctrl+Alt+Shift+F` 又难按。统一成 `Ctrl+F` 后不存在桌面/网页差异。
- 命中使用 [CSS Custom Highlight API](https://developer.mozilla.org/docs/Web/API/CSS_Custom_Highlight_API) 绘制,**不改动预览 DOM**,因此 Markdown 渲染、换行开关、自动刷新都不受影响;
- 输入即搜,`Enter` 下一个,`Shift+Enter` 上一个,`Esc` 关闭;
- `Aa` 切换大小写敏感;
- 文本预览分页时,若已加载内容中 0 命中,会自动点击预览自己的「加载更多」继续搜索(最多 20 次,避免死循环);
- 预览内容被自动刷新(文件变化)时,结果跟着重算。

## 支持范围

| 预览类型 | 支持情况 |
| --- | --- |
| Markdown / 纯文本 / 代码 | 完整支持(含分页自动加载) |
| PDF | 仅搜索当前已渲染页面的文字层(懒加载的页未渲染前搜不到) |
| HTML(渲染模式) | 插件**不接管** `Ctrl+F`:dsh 把渲染结果放在 `sandbox` iframe 里(不开放 same-origin),父页面按设计读不到 iframe 文本。此时 `Ctrl+F` 交给浏览器,浏览器自带的页内查找可以搜到 iframe 里的渲染文字;头部放大镜按钮也会隐藏。切到「打开方式 → 代码 / 纯文本」即可用插件查找 |
| Excel / 图片 | 不适用(单元格/图片没有可搜索的文本节点),同样不接管 `Ctrl+F`、不显示按钮 |

只对**当前文档在宿主 DOM 里有可搜索文本**的预览接管快捷键:HTML 渲染、图片、空文件等情况一律放行给浏览器,避免弹出一个搜不到内容的查找栏。

## 安装

包名 `@aico/dsh-doc-find`,按 AICO 插件规范组织(见文末「包结构」)。本包是手写模块加载器 bundle,没有构建步骤,`lib/client.js` 直接就是浏览器端产物。

```powershell
# 方式一:本机 link 进 profile(开发时用,路径按实际位置)
dsh plugin --profile web add link:C:/Users/Ameng/Desktop/claude_woker/cc_work/dsh-doc-find

# 方式二:装 npm pack 产物(与市场分发同形态)
npm pack
dsh plugin --profile web add .\aico-dsh-doc-find-0.1.0.tgz
```

`dsh plugin add` 会把依赖写进 profile 的 `package.json`,包内的 `dsh.bundle.patch` 负责把插件插进组合;如果手工安装,在 profile 的 `cordis.patch.yml` 追加:

```yaml
- insert:
    - id: '@aico/dsh-doc-find'
      name: '@aico/dsh-doc-find'
```

然后刷新页面(客户端 bundle 每次页面加载时从磁盘读取)或重启 `dsh web`(挂载行/包名改动需要 Host 重新组合)。

## 验证

1. 打开 dsh web,在聊天里点开一个 Markdown 文件,右侧出现预览;预览头部出现放大镜按钮,悬停提示为 `在文档中查找 (Ctrl+F)`(macOS 为 `⌘F`;桌面端相同);
2. 在文档正文里点一下(或选中一段文字),按 `Ctrl+F` → 预览右上角出现插件查找栏,输入框获得焦点,浏览器自带的查找不会出现;
3. 输入文档中存在的词 → 全部命中黄色高亮,当前命中橙色,计数显示 `n/m`;
4. `Enter` / `Shift+Enter` 在命中间跳转,视图自动滚动;`Esc` 关闭并清除高亮;
5. 把焦点放到聊天输入框(或点左侧栏),按 `Ctrl+F` → 出现的是浏览器自带的页内查找,插件查找栏不打开(验证没有全局劫持);
6. 点放大镜 → 同样打开插件查找栏。若想要"焦点不在文档时也能用键盘打开",在快捷键设置里给「在文档中查找」(`sidebar.document.find`)指定一个全局组合,提示会变成 `Ctrl+F / 你的组合`;
7. 打开一个长文本文件,搜索只在后面分页出现的词 → 计数区短暂显示“正在加载更多内容…”,随后定位到命中;
8. 打开一个 `.html` 文件(默认「HTML」渲染)→ 头部不显示放大镜,按 `Ctrl+F` 出现的是浏览器查找(可以定位 iframe 里的渲染文字);用「打开方式」切到「代码」→ 放大镜出现,`Ctrl+F` 恢复插件查找。若切换前查找栏是打开的,切到 HTML 会自动收起。

## 实现要点

- 注册位置:`sidebar.right.tab.document.actions`(预览头部动作槽,owner prop 为 `absolutePath`);
- 查找范围:`[data-textpreview-body]` 内的 `[data-document-markdown]`,没有 Markdown 根时用 body 本身;
- 上下文 `Ctrl+F` 由插件在 `document` 捕获阶段监听 `keydown` 实现:只有“焦点/选区/最近点击落在**可搜索**的可见预览内”时才 `preventDefault()` 并打开查找栏,其余情况不碰事件;选区和点击记忆保证点击正文(浏览器不把焦点给 div)后也能命中,焦点在输入框/可编辑区时一律放行;
- “可搜索”= `[data-textpreview-body]` 里(优先 `[data-document-markdown]`)当前有非空文本。HTML 渲染模式的内容在 sandbox iframe 里、父页面读不到,因此被判定为不可搜索:不接管 `Ctrl+F`、不显示按钮,让浏览器页内查找接管;
- 可选的全局入口走 `ctx.shortcuts.register`:命令 id `sidebar.document.find`,默认值留空(用户可在设置里自行绑定),`resolve()` 只在存在可见预览时返回 `{status:"handled"}`,否则 `{status:"pass"}`,事件原样传给浏览器/其他命令;
- `ctx.shortcuts` 在注册时会**检查全部 6 个 `runtime:platform` profile**,任何两个命令在同一 profile 上默认键重叠都会抛错并让整个客户端启动失败。ui-workspace 的 `session.fork` 在桌面端是 `primary+alt+F`、Web 端是 `primary+shift+F`,所以"桌面和 Web 用同一个 2 修饰键组合"做不到;本插件因此不设默认键,只保留 `Ctrl+F` 的上下文接管,桌面/网页行为一致;
- 预览根节点通过 `[data-textpreview-url]`、滚动容器通过 `data-textpreview-body` / `data-code-block-content` 定位;
- 命中使用 `Range` + `CSS.highlights`,关闭或卸载时清理。

## 开发

源码只有两个 JS 文件:

- `lib/client.js` — 浏览器端 bundle(`window.__ModuleLoader__.load({ id: "@aico/dsh-doc-find", factory })`,id 必须与包名逐字一致),改动后刷新页面即生效;
- `index.js` — Host 侧空 `apply()` 并导出 `name`,让插件能出现在 Host 的 cordis 树里。

本地 link 安装时,改完 `lib/client.js` 后刷新页面即可;`package.json` / 挂载行 / 包名的改动需要重启 Host。

## 包结构(AICO 插件规范)

```
dsh-doc-find/
├── package.json        # name @aico/dsh-doc-find; dsh.bundle.patch + dsh.client; 零 dependencies
├── cordis.patch.yml    # 插入宿主: id/name 均写包名
├── index.js            # Host 半(ESM,export name + apply)
├── lib/client.js       # 浏览器半(模块加载器 bundle,id 与包名一致)
├── locale/zh.json      # 市场/插件列表的标题与描述(en.json 选填)
├── assets/icon.svg     # 插件图标(可选)
├── LICENSE
└── README.md
```

- `engines.dsh` 声明实测通过的最低版本(`>=0.2.2-rc.1`);
- 不写运行时 `dependencies`(宿主已有的 `@deepseek-ai/cordis` 走 `peerDependencies`),`npm pack` 后应确认产物 `dependencies` 为空;
- `name` 三处一致:package.json、cordis.patch.yml 行、客户端注册 id。

## 已知限制

- 高亮依赖 CSS Custom Highlight API(Chromium 105+ / Electron 当前版本均支持);不支持时仍可计数和跳转,只是没有黄色高亮;
- PDF/Excel/HTML 受各自渲染方式限制;
- 分页自动加载会把后续页读进内存,超大文件搜索会慢一些。
