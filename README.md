# 树洞推荐

FduNav 的树洞插件，提供帖子浏览、自定义专区、离线语义推荐和推荐数据监测。模型和常用表情资源随插件包一起分发。

帖子中的常用 Unicode 表情和可识别的表情短代码直接使用本地 SVG，不需要再次请求树洞图片接口。普通帖子图片仍由宿主使用当前账号认证读取。

## 构建

插件依赖 FduNav 宿主源码。将宿主仓库放在插件目录的同级目录，或设置 `FDUNAV_HOST` 环境变量，然后运行：

```powershell
npm install
npm run package
```

构建结果位于 `package.zip`。发布插件时，请将它作为 GitHub Release 的同名附件上传。
