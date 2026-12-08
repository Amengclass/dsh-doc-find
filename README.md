# @aico/dsh-doc-find

在 dsh 右侧「文档预览」里查找内容。焦点在预览文档里时,`Ctrl+F`(macOS `⌘F`)直接打开文档内查找;焦点在聊天输入框或不在这篇文档里时,`Ctrl+F` 仍然是浏览器自带的页内查找。预览头部也保留放大镜按钮,另有一个可在快捷键设置里改键的全局命令(`Ctrl+Alt+F`,桌面端 `Ctrl+Shift+F`)。

## 解决什么问题

dsh 的右侧 Sidebar 文档预览(`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`)支持 Markdown、代码、纯文本、PDF、Office/Excel、HTML 和图片。它本身**没有**查找功能,所以:

- 按 `Ctrl+F` 触发的是 Chromium 自带的页面查找:搜的是整个应用 DOM,不区分预览区,也没有“下一个/上一个”在文档内的定位;
- 文本预览是分页读取的,浏览器查找看不到还没加载的页;
- 代码预览的行号、工具栏文字也会被浏览器查找命中。

本插件补上“文档内查找”:高亮全部命中、计数、上下跳转、自动加载后续分页。

## 功能

- 预览头部增加放大镜按钮,点击打开/关闭查找栏;
- **焦点在文档里时,`Ctrl+F` / `⌘F` 打开文档内查找**(焦点指:文档内元素获得焦点、文档里有文字选区、或最近一次点击落在文档上);焦点在聊天输入框、左侧栏或其他地方时,`Ctrl+F` 仍然交给浏览器,不会全局劫持;
- 文档内查找同时是注册在 dsh 快捷键服务(`ctx.shortcuts`)里的独立命令,可以在快捷键设置里改键,也出现在键盘参考里;
- 注册命令的默认绑定(每个 profile 都避开 ui-workspace 内置的 `session.fork`,它占用了另一种组合):

  | 运行环境 | Windows | macOS | Linux |
  | --- | --- | --- | --- |
  | Web 浏览器 | `Ctrl+Alt+F` | `⌘⌥F` | 不绑定 |
  | 桌面端 | `Ctrl+Shift+F` | `⌘⇧F` | `Ctrl+Shift+F` |

  Web 上 Linux 不绑定,是因为 dsh 的 Web 默认绑定白名单在该平台只放行 `Mod+/`、`Mod+Shift+,`、`Mod+Shift+.`;需要时可在快捷键设置里手动改。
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
| Excel / HTML / 图片 | 不适用(单元格/iframe/图片没有可搜索的文本节点) |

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

1. 打开 dsh web,在聊天里点开一个 Markdown 文件,右侧出现预览;预览头部出现放大镜按钮,悬停提示应同时列出两种方式(Web/Windows 为 `在文档中查找 (Ctrl+F / Ctrl+Alt+F)`);
2. 在文档正文里点一下(或选中一段文字),按 `Ctrl+F` → 预览右上角出现插件查找栏,输入框获得焦点,浏览器自带的查找不会出现;
3. 输入文档中存在的词 → 全部命中黄色高亮,当前命中橙色,计数显示 `n/m`;
4. `Enter` / `Shift+Enter` 在命中间跳转,视图自动滚动;`Esc` 关闭并清除高亮;
5. 把焦点放到聊天输入框(或点左侧栏),按 `Ctrl+F` → 出现的是浏览器自带的页内查找,插件查找栏不打开(验证没有全局劫持);
6. 任意位置按 `Ctrl+Alt+F`(或点放大镜)→ 同样打开插件查找栏,这是可在快捷键设置里改键的全局入口;
7. 打开一个长文本文件,搜索只在后面分页出现的词 → 计数区短暂显示“正在加载更多内容…”,随后定位到命中。

## 实现要点

- 注册位置:`sidebar.right.tab.document.actions`(预览头部动作槽,owner prop 为 `absolutePath`);
- 查找范围:`[data-textpreview-body]` 内的 `[data-document-markdown]`,没有 Markdown 根时用 body 本身;
- 上下文 `Ctrl+F` 由插件在 `document` 捕获阶段监听 `keydown` 实现:只有“焦点/选区/最近点击落在可见预览内”时才 `preventDefault()` 并打开查找栏,其余情况不碰事件;选区和点击记忆保证点击正文(浏览器不把焦点给 div)后也能命中,焦点在输入框/可编辑区时一律放行;
- 全局入口走 `ctx.shortcuts.register`:命令 id `sidebar.document.find`,`resolve()` 只在存在可见预览时返回 `{status:"handled"}`,否则 `{status:"pass"}`,事件原样传给浏览器/其他命令;
- `ctx.shortcuts` 在注册时会**检查全部 6 个 `runtime:platform` profile**,任何两个命令在同一 profile 上默认键重叠都会抛错并让整个客户端启动失败。ui-workspace 的 `session.fork` 在桌面端是 `primary+alt+F`、Web 端是 `primary+shift+F`,所以本插件的默认值按 profile 取另一种组合(见上表),并且 Web 端还要过白名单(`Mod+F` 会以 “Unsupported Web shortcut” 被拒绝);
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
