# FduNav 树洞插件

这是 **[FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 的插件**，不是桌面程序本体，也不是独立的树洞客户端。它在宿主中提供树洞浏览、关键词搜索、标签分页、本地推荐和四种阅读界面。账号登录、校园论坛认证、网络权限均由宿主管理。

## 安装与使用

1. 先安装 [FduNav Desktop 本体](https://github.com/CPJiNan/FduNav-Desktop)，在宿主设置中完成旦挞登录。
2. 在宿主的插件管理中安装「树洞推荐」。手动安装时，使用[插件 Releases](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/releases) 中相应版本的 `package.zip`，或按下文从源码构建。GitHub 的 Source code ZIP 不是插件安装包。
3. 打开插件的「树洞」页面。顶部可切换推荐、最新帖子和最新回复；点帖子进入楼层，点标签进入该标签的结果页。主题可从工具栏或树洞设置中切换。

| 界面 | 阅读方式 |
| --- | --- |
| 默认素净 | 跟随宿主明暗模式，按时间或推荐顺序阅读。 |
| 线装古籍 | 从右向左展卷，向下滚动翻阅。搜索、分类、正文和设置竖排；时间用干支与时辰，作者在书叶左下落印，洞主另加一方印。首楼称「唱」，其他楼层按身份称「參階唱」「伍階和」等。 |
| 旦园晨报 | 按热度调整字号和版幅；帖子、回复及图集按可用栏宽填排。长文可就地展开、收起；窄窗使用单栏。 |
| 日月光华 | 命令行式记录列表，按帖子号、Unix 秒时间戳、浏览数和回复数扫描。打开详情后进入楼层日志，显示楼层编号、作者和时间。 |

古籍的正文、控件、印章与标点共用 **华文行楷（STXingkai）**。字体从操作系统读取，安装包不分发商业字体。未安装或某字不在字体内时，系统会回退；要得到指定字形，请先安装有授权的华文行楷，再重启宿主。

[古籍书页](docs/guji-feed.png) · [晨报版面](docs/broadsheet-feed.png) · [终端列表](docs/terminal-feed.png)

## 终端操作

| 输入 | 作用 |
| --- | --- |
| `j` / `k`，`Enter` | 在可见记录间移动焦点，打开选中的帖子。 |
| `g` / `G`，`q` | 到当前列表顶部／底部，或返回上一层。 |
| `:`，上下方向键 | 打开命令行；回看或前移本次会话的命令历史。 |
| `pwd`，`ls`，`cd ..` | 显示当前视图路径，回到帖子列表，或返回上一层。 |
| `grep 校园`，`sort new` | 搜索关键词；排序可选 `rec`、`new`、`reply`。 |
| `theme guji`，`conf`，`sync` | 切换主题、打开设置、刷新主列表。主题 ID 为 `default`、`guji`、`broadsheet`、`terminal`。 |

这些是插件内置命令，不会执行系统 Shell。普通关键词搜索不提供帖子号直达或楼层定位。

## 搜索、推荐与图片

- **搜索和标签不同。** 关键词搜索使用论坛搜索结果；标签页还会按时间翻阅帖子并匹配标签。因此正文不含标签名的旧帖也可以找到。连续数页没有命中时，可选择「加载更早的帖子」继续。
- **统计区分零和未知。** 搜索结果未携带浏览数或回复数时，插件尝试补查。确认的零显示为零，无法取得的数值显示「未知」。
- **推荐在本机计算。** 推荐使用标签偏好、点击历史与随包的编码器资源；可以在设置中管理屏蔽项。浏览论坛和首次读取普通图片仍然需要网络。
- **图片走宿主授权接口。** 本地贴纸随包提供；远程图片按帖子给出的原图、缩略图和备用地址读取。列表、主题和详情可复用已成功解码的图源。若宿主拒绝某张图且无可用备选，悬停失败提示可查看原因和不含查询参数的图片路径。请勿在问题报告中附带登录凭据。

## 从源码构建

构建会引用宿主的 SDK、React 和 Vite。准备本仓库和宿主源码，分别安装锁文件中的依赖。以下命令在插件根目录执行，示例假定宿主检出在同级目录 `FduNav-Desktop`：

```powershell
$env:FDUNAV_HOST = (Resolve-Path ..\FduNav-Desktop).Path
npm.cmd ci --prefix $env:FDUNAV_HOST
npm.cmd ci
npm.cmd run package
```

`npm run build` 生成 `dist/`；`npm run package` 同时生成根目录的 `package.zip`。直接打开 `dist/index.html` 不会建立宿主的插件连接。

## 验证与目录

```powershell
node --test tests/*.test.mjs
& "$env:FDUNAV_HOST\node_modules\electron\dist\electron.exe" tests/theme-smoke.cjs
```

单元测试需要支持直接加载 TypeScript 的 Node.js。先构建再运行 Electron 测试：它用模拟论坛响应驱动生产包，检查图片解码、四种主题、键盘导航、布局、旧帖分页和 CSP，不需要真实账号。

| 位置 | 内容 |
| --- | --- |
| `plugin.json` | 插件标识、版本、页面入口及权限声明。 |
| `src/TreeholePage.tsx`、`src/styles/treehole.css` | 列表、帖子详情、设置及主题布局。 |
| `src/treehole-client.ts`、`src/treehole-tag-pages.ts` | 宿主接口适配、图片读取、统计补查和标签分页。 |
| `resources/` | 随包的推荐模型与表情资源。 |
| `tests/` | 数据适配、古籍文字与时刻测试，以及 Electron 集成测试。 |

项目许可见 [LICENSE](LICENSE)。宿主程序的安装、账号登录及宿主 API 问题请参阅 [FduNav Desktop 仓库](https://github.com/CPJiNan/FduNav-Desktop)。
