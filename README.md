# 小小旷野 · Little Wilds

十二处风景，一日光阴。一个可以旋转、缩放、调节日夜与风力的 3D 微缩场景 Demo。

Twelve interactive miniature worlds, rendered with restrained cel shading,
hand-drawn outlines, and a cutaway diorama base. Built with Three.js and vanilla JavaScript.

[在线体验 / Live demo](https://oimil.github.io/little-wilds/) · [MIT License](LICENSE)

## 场景

| 场景 | 内容 |
| --- | --- |
| 风栖草原 | 风车、起伏牧坡与活动羊群 |
| 雾杉木屋 | 针叶林、石屋与林间溪谷 |
| 坡上钟声 | 顺坡生长的石屋、台阶与钟楼 |
| 雪线来信 | 雪峰、高山湖泊与露营地 |
| 白崖听海 | 白垩悬崖、灯塔与拍岸海浪 |
| 远帆货港 | 岸桥、货轮与港口运输 |
| 白墙丘居 | 白墙民居、果树、溪桥与羊群 |
| 渔火小岛 | 坡地渔村、港湾与小船 |
| 海峡长虹 | 悬索桥、沿海林地与桥上车流 |
| 山谷慢车 | 山间铁路、贯通隧道与蒸汽列车 |
| 沙漠绿洲 | 土坯建筑、椰枣树、流水与商队 |
| 雪岭藏居 | 雪岭、藏式院落、高原草甸与牦牛 |

## 操作

- 鼠标拖动或单指拖动：旋转；滚轮或双指捏合：缩放。
- 双指拖动：小范围平移；归位按钮：平滑恢复默认视角。
- 底部调节全天时间、风力与暂停；右上角调节描边、清晰度和阴影。
- 快捷键 `1`–`9` 选择前九景，`0` 选择慢车，`O` 选择绿洲，`T` 选择藏居。

## 本地开发

需要 Node.js 22 或更新版本，以及 npm。

```sh
npm ci
npm run dev
```

用浏览器打开终端显示的 `http://127.0.0.1:4173`。这是仅监听本机的开发服务，
不是远程服务器。开发入口为 `collection.html`。

## 构建与离线使用

```sh
npm run build
```

输出到 `dist/`。`dist/index.html` 已内嵌全部场景、Three.js 和样式，
不依赖 CDN，也不需要额外下载模型；可部署在 GitHub Pages 的项目子路径下。

也可以单独导出一个新的离线目录：

```sh
npm run export:offline -- offline-export
```

导出目录必须是新的目录，以免覆盖已有离线快照。使用 Safari、Chrome 或 Edge
直接打开导出目录里的 `index.html`；不要使用系统文件快速预览。
分发构建文件时一并保留许可证及第三方声明。

## GitHub Pages

仓库包含自动部署配置 `.github/workflows/pages.yml`：

1. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 推送到 `main`，或在 Actions 中手动运行 **Deploy demo to GitHub Pages**。
3. 工作流运行语法检查、测试和静态构建，再部署 `dist/`。

Pull Request 只运行检查，不部署。第三方 Fork 需要在自己的仓库启用 Pages，
并将本文顶部的体验链接改为自己的地址。

## 检查

```sh
npm run check
npm test
```

测试覆盖场景几何、动物和交通运动、道路与桥头衔接、加载反馈、相机控制、
材质及静态导出等逻辑。自动测试不代替 WebGL 实机与手机画面检查。

## 目录

```text
src/                  十二景、交互、材质和样式
tests/                自动化回归测试
scripts/              语法检查、构建和离线导出
.github/workflows/    检查与 Pages 自动部署
licenses/             第三方许可证
collection.html       开发页面
server.mjs            本地开发服务
```

仓库只保留当前 Demo 的源码与必要说明，不包含过程截图、参考附件、旧游戏、
历史离线版、备份或本机依赖。`dist/` 和 `node_modules/` 不提交到源码仓库。

## 运行环境与限制

需要支持 WebGL 2 的现代浏览器。复杂场景和预加载会占用一定显存；低性能设备
可以降低清晰度、描边层级及阴影精细度，必要时关闭其他 3D 页面。
场景按需构建并在后台预加载，但首次进入复杂场景仍可能需要等待。
画面偏好保存在当前浏览器的本地存储中。

## 许可

本项目采用 [MIT License](LICENSE)。Three.js 等组件保留各自声明，
详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
