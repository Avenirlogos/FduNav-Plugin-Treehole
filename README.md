# （更好的树洞）FduNav 树洞插件

这是 **[FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 的插件**，不是桌面程序本体，也不是独立的树洞客户端。它在宿主中提供树洞浏览、关键词搜索、标签分页、本地推荐和四种阅读界面。账号登录、校园论坛认证、网络权限均由宿主管理。

**推荐不只看发帖时间。** 比如，最近常看选课讨论，或把「选课」标为喜欢，相关帖子就更容易排到前面。排序也会考虑帖子有多少人浏览、回复，以及最近是否还有人参与讨论。当几篇帖子的得分接近时，推荐页会穿插不同话题，让你也能看到平时较少点开的内容。

## 安装与使用

1. 先安装 [FduNav Desktop 本体](https://github.com/CPJiNan/FduNav-Desktop)，在宿主设置中完成旦挞登录。
2. 在宿主的插件管理中安装「树洞推荐」。手动安装时，使用[插件 Releases](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/releases) 中相应版本的 `package.zip`，或按下文从源码构建。GitHub 的 Source code ZIP 不是插件安装包。
3. 打开插件的「树洞」页面。顶部可切换推荐、最新帖子和最新回复；点帖子进入楼层，点标签进入该标签的结果页。主题可从工具栏或树洞设置中切换。

## 搜索、推荐与图片

- **搜索和标签不同。** 关键词搜索使用论坛搜索结果；标签页还会按时间翻阅帖子并匹配标签。因此正文不含标签名的旧帖也可以找到。连续数页没有命中时，可选择「加载更早的帖子」继续。
- **推荐在本机计算。** 推荐使用标签偏好、点击历史与随包的编码器资源；可以在设置中管理屏蔽项。浏览论坛和首次读取普通图片仍然需要网络。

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

项目许可见 [LICENSE](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/blob/main/LICENSE)。宿主程序的安装、账号登录及宿主 API 问题请参阅 [FduNav Desktop 仓库](https://github.com/CPJiNan/FduNav-Desktop)。
