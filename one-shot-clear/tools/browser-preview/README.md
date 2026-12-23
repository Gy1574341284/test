# 浏览器测试预览（非正式 Cocos 引擎）
本目录仅为开发自测，正式游戏仍使用 Creator 3.8.5 + TypeScript + Cocos Box2D。预览服务器按请求转换同一份项目 TS 源码，通过独立的测试渲染适配层和 Cocos 3.8.5 使用的 @cocos/box2d 1.0.1 库运行，不改变正式代码或发布架构。不能替代 Cocos 编辑器、微信真机与广告 SDK 验证。

在本目录安装独立测试依赖（npm install --ignore-scripts），运行 npm run preview，打开 http://127.0.0.1:8765。只监听本机；不公开发布，不生成 Cocos 构建目录。测试预览的开发存档与正式版隔离。

V0.5：录制画面按钮可录制实际游戏画布并下载 WebM（不录声音），便于逐帧检查粒子和结算。退出录制只停止画布捕获，不影响存档。建议检查第 4、9 关的连锁，第 151 关的支撑倒塌，第 301 关的磁力和第 401 关的复合机关。具体自动检查命令参见 `../../docs/v05-animation-verification.md`。

V0.7：跳转 1–10 为新拆塔模式，点击「经典」打开原版对应关，11–500 保留原版。两种模式独立存档。

V0.8：第2–10关各有免费道具教学；最多双槽、首次真实发射后锁定，正常/低画质均保留道具标记。专项运行：`node test-tower-props.mjs`、`node test-tower-economy.mjs`、`node test-tower-prop-vfx.mjs`、`node test-tower-entry.mjs`。

V0.9：默认「一笔引爆」，1–10 开启新能量配方；浏览器顶部「拆塔」选择历史10关、「经典」选择旧500关。手指在板内画线，松手批量传播，不使用弹射动作。三个模式存档隔离。端到端测试 `node test-energy-entry.mjs`。

V1.0：默认果冻融合，10关重做。成长收藏、拖尾、图鉴、奖杯与无尽接力通过首页进入；视频入口仅在真实广告位配置后显示。运行 `node test-energy-fusion.mjs`、`node verify-energy-levels.mjs`、`node test-energy-view.mjs`、`node test-energy-growth.mjs`、`node test-energy-entry.mjs` 复验。
