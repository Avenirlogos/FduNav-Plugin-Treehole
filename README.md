# FduNav 树洞插件

> 为 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 提供更好用的树洞浏览、搜索与本地推荐体验。

本仓库是 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 的扩展插件，**并非桌面程序本体，也不是独立的树洞客户端**。插件在宿主内提供树洞浏览、关键词搜索、标签分页、本地推荐以及四种阅读界面；账号登录、校园论坛认证与网络权限均由宿主统一管理。

## 功能特点

- **不止按时间排序的本地推荐**：排序不仅看发帖时间，也会综合你的兴趣与帖子热度。例如，如果你最近常看选课讨论，或将「选课」标为喜欢，相关帖子会更容易靠前展示；同时还会参考浏览量、回复数及近期活跃度。当多篇帖子得分接近时，推荐页会自动穿插不同话题，避免信息茧房，让你也能刷到平时较少点开的内容。
- **四种阅读界面**：支持在工具栏或树洞设置中随时切换阅读主题。
- **灵活检索与旧帖回溯**：区分关键词搜索与标签分页，兼顾检索效率与历史贴覆盖率。

## 安装与使用

1. **安装宿主并登录**：先安装 [FduNav Desktop 本体](https://github.com/CPJiNan/FduNav-Desktop)，并在宿主设置中完成「旦挞登录」。
2. **安装插件**：在宿主的「插件管理」中安装 **树洞推荐**。
   - 如需手动安装，请前往 [Releases](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/releases) 下载对应版本的 `package.zip`，或参考下文从源码构建。
   - > **注意**：GitHub 自动生成的 `Source code (zip)` 不是插件安装包，无法直接导入。
3. **开始使用**：打开插件的「树洞」页面即可浏览：
   - 顶部支持切换 **推荐**、**最新帖子** 和 **最新回复**；
   - 点击帖子查看楼层详情，点击标签进入该标签的结果页；
   - 可在工具栏或「树洞设置」中切换阅读主题。

## 搜索、推荐与联网说明

- **关键词搜索 vs. 标签分页**：关键词搜索直接返回论坛搜索结果；标签页则会按时间向前翻阅帖子并按标签匹配，因此即使正文未出现标签名，也能找到对应的旧帖。若连续多页没有命中，可点击「加载更早的帖子」继续翻查。
- **本地推荐计算**：推荐算法完全在本机运行，结合你的标签偏好、点击历史与随包内置的编码器资源生成排序，并支持在设置中管理屏蔽项。
- **联网范围**：浏览论坛内容以及首次加载普通图片仍需联网；内置表情与推荐模型随插件包提供。

## 从源码构建

插件构建依赖宿主的 SDK、React 与 Vite，因此需要同时准备本仓库与宿主源码，并按锁文件安装依赖。

以下命令在**插件根目录**下使用 PowerShell 执行（示例假定宿主仓库位于同级目录 `..\FduNav-Desktop`）：

```powershell
$env:FDUNAV_HOST = (Resolve-Path ..\FduNav-Desktop).Path
npm.cmd ci --prefix $env:FDUNAV_HOST
npm.cmd ci
npm.cmd run package
```

- `npm run build`：生成构建产物 `dist/`。
- `npm run package`：完成构建并在根目录打包生成 `package.zip`。
- 直接在浏览器中打开 `dist/index.html` 不会建立与宿主的插件通信连接，需通过宿主加载。

## 测试与验证

```powershell
node --test tests/*.test.mjs
& "$env:FDUNAV_HOST\node_modules\electron\dist\electron.exe" tests/theme-smoke.cjs
```

- **单元测试**：需要支持直接加载 TypeScript 的 Node.js 版本。
- **Electron 集成测试**：请先完成构建再运行。测试通过模拟论坛响应驱动生产包，自动校验图片解码、四种主题、键盘导航、页面布局、旧帖分页与 CSP 策略，**无需真实账号**。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `plugin.json` | 插件标识、版本、页面入口及权限声明 |
| `src/TreeholePage.tsx`、`src/styles/treehole.css` | 列表、帖子详情、设置界面及主题样式 |
| `src/treehole-client.ts`、`src/treehole-tag-pages.ts` | 宿主接口适配、图片读取、统计补查与标签分页逻辑 |
| `resources/` | 随包分发的推荐模型与表情资源 |
| `tests/` | 数据适配、古籍文字与时刻单元测试，以及 Electron 集成测试 |

## 许可与反馈

- 本项目开源许可详见 [LICENSE](https://github.com/Avenirlogos/FduNav-Plugin-Treehole/blob/main/LICENSE)。
- 关于宿主程序的安装、账号登录及宿主 API 相关问题，请参阅 [FduNav Desktop 仓库](https://github.com/CPJiNan/FduNav-Desktop)。
