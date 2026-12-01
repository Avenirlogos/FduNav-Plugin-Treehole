# 树洞推荐

FduNav 的树洞插件，提供帖子浏览、自定义专区、离线语义推荐和推荐数据监测。模型资源随插件包一起分发。

## 构建

插件依赖 FduNav 宿主源码。将宿主仓库放在插件目录的同级目录，或设置 `FDUNAV_HOST` 环境变量，然后运行：

```powershell
npm install
npm run package
```

构建结果位于 `package.zip`。发布插件时，请将它作为 GitHub Release 的同名附件上传。
