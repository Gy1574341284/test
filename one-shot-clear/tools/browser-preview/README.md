# 浏览器测试预览（非正式 Cocos 引擎）
本目录仅为开发自测，正式游戏仍使用 Creator 3.8.5 + TypeScript + Cocos Box2D。预览服务器按请求转换同一份项目 TS 源码，通过独立的测试渲染适配层和 Cocos 3.8.5 使用的 @cocos/box2d 1.0.1 库运行，不改变正式代码或发布架构。不能替代 Cocos 编辑器、微信真机与广告 SDK 验证。

在本目录安装独立测试依赖（npm install --ignore-scripts），运行 npm run preview，打开 http://127.0.0.1:8765。只监听本机；不公开发布，不生成 Cocos 构建目录。测试预览的开发存档与正式版隔离。


## 测试命令
- `npm run smoke`：逻辑、存档和广告回调模拟单元测试。
- `npm run replay -- 1 500 /tmp/osc-preview-replays.json`：500 关候选回放搜索，每条以相同初始测试世界对比 30/60 FPS。
- 关卡编辑器通过主页链接进入，可以拖动目标、编辑 HP / 颜色 / 弹药、检查布局、导出草稿、按角度和速度复核回放。
- 官方声明类型检查使用 `@cocos/creator-types@3.8.5` 配合 TypeScript `--noEmit`；不会生成 Creator 构建物。
