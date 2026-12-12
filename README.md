# FduNav 树洞插件

**树洞推荐** 是 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 的阅读插件。你可以按时间浏览树洞，也可以让本机根据你常看的话题重新排序。插件依赖桌面程序提供登录和论坛访问，不能独立运行。

[下载插件安装包](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/releases/latest/download/package.zip) · [版本记录](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/releases) · [反馈问题](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/issues)

## 安装和更新

1. 安装 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop)，在设置中完成旦挞登录。
2. 打开宿主的插件市场，搜索「树洞推荐」并安装。手动安装时，请选用 Release 附件中的 `package.zip`，不要使用 GitHub 自动生成的 `Source code (zip)`。
3. 打开「树洞」页面。在顶部切换「推荐」「最新帖」「最新回复」，点击帖子查看楼层，点击标签查看同一话题。

已安装旧版时，请在宿主的插件管理中检查更新。安装后可在「已安装」中核对版本号。

## 推荐怎样工作

假设你最近常看选课讨论，或者在「选课」标签页点了「喜欢」，相关帖子就更有机会排到前面。排序还会参考发帖时间、浏览量、回复数和近期活跃度。几篇帖子分数接近时，推荐页会尝试穿插不同话题，让其他讨论也有机会出现在首页。

- **调整兴趣**：在标签页选择「喜欢」或「不感兴趣」。想固定查看某个方向，可以在专区栏添加自定义专区。
- **过滤内容**：在树洞设置中管理屏蔽标签和栏目，也可以在帖子详情里屏蔽单帖。
- **查看推荐结果**：打开树洞设置右上角的仪表盘，查看近期推荐的话题分布、下一批候选预估、点击偏好和本地评分情况。
- **只看最新动态**：切到「最新帖」查看新发布的帖子，或切到「最新回复」跟进有新回复的讨论。

推荐排序在本机完成。读取帖子、搜索论坛、按兴趣查找候选帖和加载普通图片仍需联网。账号登录、论坛认证和网络权限由宿主管理。

## 四种阅读主题

在顶部工具栏或「树洞设置」里切换。下图使用同一组模拟帖子，便于比较排版。

| 默认 | 古籍 |
| --- | --- |
| ![默认主题的帖子列表](docs/default-feed.png) | ![古籍主题的纵排书页](docs/guji-feed.png) |
| 卡片列表，保留标签、最新回复和浏览统计。 | 烛影纸色、行楷竖排，从右向左翻阅。正文保留阿拉伯数字，作者以印章落款。 |
| **日报** | **终端** |
| ![日报主题的多栏版面](docs/broadsheet-feed.png) | ![终端主题的命令行列表](docs/terminal-feed.png) |
| 可切换单栏和多栏。字号随篇幅和热度变化，长文可展开。 | 等宽字体、树形回复和 Unix 时间戳，支持键盘浏览和命令行。 |

查看详情页：[古籍](docs/guji-thread.png) · [日报](docs/broadsheet-thread.png) · [终端](docs/terminal-thread.png) · [古籍窄窗设置](docs/guji-settings-narrow.png)

终端主题下，按 `j`、`k` 移动焦点，按 `Enter` 打开帖子，按 `q` 返回。按 `/` 搜索，按 `:` 进入命令行，例如输入 `sort new` 切换到最新帖，输入 `conf` 打开设置。

## 检索和图片

**搜索不到旧帖？** 关键词搜索使用论坛返回的结果。点击标签后，插件还会向前翻阅帖子并匹配标签，因此正文里没有标签名的帖子也可能找到。连续多页没有命中时，点击「加载更早的帖子」继续翻查。

**图片加载失败？** 点击失败提示可以重试。插件会尝试同一张图片的其他可用来源。部分图片依赖宿主对图床错误类型标记的兼容处理，建议同时更新 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop/pull/50)。反馈时请说明宿主版本、插件版本、主题、出错位置和错误提示，不要附上登录凭据或包含个人信息的原帖。

## 从源码构建

建议使用 Node.js 24。构建需要宿主源码中的 SDK、React 和 Vite。下面的 PowerShell 命令从插件根目录执行，假设两个仓库位于同级目录。

```powershell
$env:FDUNAV_HOST = (Resolve-Path ..\FduNav-Desktop).Path
npm.cmd ci --prefix $env:FDUNAV_HOST
npm.cmd ci
npm.cmd run package
```

`npm run build` 生成 `dist/`，`npm run package` 另在根目录生成 `package.zip`。请通过宿主加载安装包，直接打开 `dist/index.html` 无法连接宿主服务。

### 验证

```powershell
node --test tests/*.test.mjs
& "$env:FDUNAV_HOST\node_modules\electron\dist\electron.exe" tests/theme-smoke.cjs
```

先构建再运行 Electron 测试。测试用模拟论坛响应驱动生产包，覆盖四套主题、图片解码和重试、键盘操作、刷新、标签分页与内容安全策略，无需真实账号。

### 代码导航

| 路径 | 内容 |
| --- | --- |
| `plugin.json` | 插件标识、版本、页面入口及权限 |
| `src/TreeholePage.tsx`、`src/TreeholeContent.tsx` | 列表、楼层、图文解析及图片预览 |
| `src/styles/`、`src/GujiPrint.tsx`、`src/NewsFold.tsx` | 主题样式、古籍印章和日报折叠 |
| `src/treehole-client.ts`、`src/treehole-session.ts`、`src/treehole-tag-pages.ts` | 宿主接口、会话缓存和标签分页 |
| `src/treehole-recommendations.ts`、`src/treehole-buffer.ts`、`src/TreeholeMonitor.tsx` | 推荐排序、候选预取和仪表盘 |
| `resources/`、`tests/` | 随包资源和自动化测试 |

## 许可与反馈

项目许可见 [LICENSE](LICENSE)。插件问题请提交到[本仓库 Issues](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/issues)，宿主安装和账号登录问题请参阅 [FduNav Desktop 仓库](https://github.com/CPJiNan/FduNav-Desktop)。
