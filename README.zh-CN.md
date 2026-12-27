[English](./README.md) | **中文**

# TritonPlan

**一款以日历为核心的 UCSD 排课工具——找回新版 Triton Student System（TSS）没有提供的 WebReg "plan" 视图。**

**➡️ 打开排课网站：<https://tritonplan.cn>**
**➡️ 安装扩展：[Chrome 应用商店](https://chromewebstore.google.com/detail/tritonplan/lnchlccmjhhpbbemlfnpldooeehcmjel)**

老 WebReg 会把你的一周画成日历——上课时间、地点、教授、Section、期末考试一目了然，选课前就能看到时间冲突。新 TSS 没有这个功能。TritonPlan 把它重建了出来，由两部分组成：

1. **一个 Chrome / Edge 扩展**：被动读取 TSS 本就展示给你的课程数据，在每个可选的 Section 上加一个 **"+ TritonPlan"** 按钮。
2. **一个排课网站**：把你的一周画成日历并标出冲突。登录后方案保存在你的账号里，换设备也能接着用。

> **非官方、学生自制工具。** 与 UC San Diego 无隶属关系，未获其授权或认可。详见[免责声明](#免责声明)与 [PRIVACY.md](./PRIVACY.md)。

---

## 功能

- **每周日历**——每节 Lecture、Discussion、Lab 按天和时段排布，今天所在列有实时的"当前时间线"。
- **时间冲突检测**——相互重叠的上课时段会亮起，一眼看清撞在哪。
- **期末视图**——期末考试按日期排列，另有一张 finals 周日历（含周六周日），并单独检测期末冲突。
- **期中视图**——期中考试也有同样的视图，前提是 TSS 里能看到这门课的期中时间。
- **切换 Section**——对比一门课的各套 Lecture / Discussion / Lab 组合（标注 LEC / DIS / LAB 和剩余名额），在排课表里直接换掉冲突的那套。
- **跳回 TSS**——点日历上的课程代码回到 TSS 中的那门课，也可以直接跳到该 Section 的 booking 页面。
- **校园地图**——站内自带校园地图，2D、3D 都有，标出你的上课、期中和期末地点。选两个地点，能看到步行路线和大概要走多久。
- **教学楼查询**——点上课地点，弹窗显示这是哪栋楼，可以在校园地图上查看，或打开 Google Maps。
- **多个方案和学期**——一个学期可以存几个方案，复制一份来试改动，也可以切换学期。
- **选课要求**——在 TSS 里打开过的课，课程卡片上能看到 TSS 列出的先修要求。
- **选课时间**——从 TSS "My Appointment Times" 被动捕获的 First Pass / Second Pass 等窗口常驻 planner 顶栏，随时知道自己什么时候能选课。完全私有：只在你自己的账号里。
- **放进日历**——点顶栏的 **Calendar** → 选一个方案 → Apple 或 Google 日历。课程、教室、期末考试和期中考试都会出现在日历里，改方案后日历跟着更新。日历链接是私密的（拿到链接的人能看到这些方案），可随时在账号菜单的 **Calendar subscription** 里重置。
- **分享给朋友**——账号菜单 → **Share with friends** → 选一个方案生成链接。拿到链接的人不用账号就能在这份方案的副本里切换 Section，所有人实时看到变化，还可以把里面的课存进自己的方案。你自己的方案不会被改动，副本 7 天后删除。
- **教授评分**——每张课程卡片上都有 RateMyProfessors 评分。只有老师名字会发到我们的服务器，不会向 RMP 发送任何关于你的信息。
- **账号**——用邮箱 + 密码或 Google 登录；方案存在我们的服务器上，不只是留在某一个浏览器里。
- **Syllabus Gallery**——同学分享的往届 syllabus 和课件，按课程、学期、老师浏览；打开文件需要 UCSD 账号。
- **季节皮肤**——日历背后有一幅像素风景，跟着季节和节日换。在账号菜单的 **Appearance** 里可以自己挑、调课程块的玻璃效果，也可以关掉。

## 截图

![高亮时间冲突的每周日历](docs/screenshots/calendar.png)

![切换 Section 消解冲突](docs/screenshots/section-switch.gif)

![期末视图标记两场重叠的期末考](docs/screenshots/finals.png)

![注入在 TSS Section 卡片上的 "+ TritonPlan" 按钮](docs/screenshots/tss-button.png)

![教学楼弹窗与地图链接](docs/screenshots/building-popover.png)

---

## 工作原理：捕获服务器本来就发给你的 OData

TSS 是一个 SAP（SAPUI5 / Fiori）网页应用。你浏览 Schedule of Classes 时，TSS 服务器把课程数据以 **OData**（JSON）响应发到你的浏览器，页面再渲染到屏幕上。

TritonPlan 需要的仅此而已。扩展在这些响应**到达你浏览器时把它们复制一份**——那是服务器本来就已经发给*你*的数据——从中解析出课表，交给你浏览器里的排课网站，由它存进你的账号。扩展从不向 TSS 服务器索取任何东西。

这条被动式设计是整个产品的铁律：

- **零自发请求。** 扩展只观察 TSS 页面自己抓取的响应（对页面自己的 `fetch`/`XHR` 做 `response.clone()`），从不自己发起、重放、重试、预取或轮询。
- **零自动化。** 从不点击 TSS 的按钮，从不替你提交任何东西。
- **流量无差别。** 因为它不产生任何额外流量，你的流量与其他任何学生逐字节一致。
- **最小权限。** 仅 `storage` 和 `tabs`，外加对 `tss.ucsd.edu` 和排课网站的主机访问，以及 `www.ratemyprofessors.com` 上的一个小脚本：中文浏览器里 RMP 会因为它自己的 cookie 报错，脚本只修这一个 cookie。没有统计，没有追踪。

---

## 使用方法

1. **[安装扩展](https://chromewebstore.google.com/detail/tritonplan/lnchlccmjhhpbbemlfnpldooeehcmjel)**（Edge 也可以直接从 Chrome 应用商店安装）。
2. 照常在 TSS 里浏览 **Schedule of Classes**。
3. 在想要的 Section 上点 **"+ TritonPlan"**——你会来到排课网站，那个 Section 已经摆好。
4. 调整各门课的 Section 避开冲突，再看一眼 **Finals** 视图。
5. 用顶栏的 **Calendar** 把方案放进 Apple 或 Google 日历，或在账号菜单里把链接发给朋友。

<details>
<summary>手动安装（加载已解压的扩展）</summary>

1. 从源码构建：`npm install && npm run build -w @triton/extension` → `extension/dist`。
2. 打开 `chrome://extensions`，开启**开发者模式**，点击**加载已解压的扩展程序**，选择 `extension/dist`。

</details>

**平台支持：** 扩展在任意操作系统的 Chrome / Edge（MV3）上运行；排课网站支持任何现代浏览器，手机上有专门的布局。

---

## 隐私

用邮箱 + 密码或 Google 登录。我们把你的邮箱（用 Google 登录或做 UCSD 验证时还有 Google 账号编号）、方案、浏览过的课程、已选 / 候补 / 已注册标记和选课时间窗存放在一台服务器上（腾讯云，美国硅谷）。不出售、没有广告、没有统计、没有第三方追踪。随时可在账号菜单里删除账号。日历链接也存放在服务器上（拿到链接的人能看到你放进日历的方案；删除账号时一并删除）。你分享的方案会存一份副本，拿到链接的人都能查看并切换其中的班级；创建 7 天后删除。评分来自大约每月更新一次的 RateMyProfessors 公开 UCSD 老师名单，不会向 RMP 发送任何关于你的信息。扩展依旧只读取 TSS 页面自己已经收到的数据，不向 TSS 发任何请求。传到 Syllabus Gallery 的文件，给人看之前都会先检查，通常由 Anthropic 的 Claude 来做；不显示是谁传的；删掉账号后文件仍会留下。详见 [PRIVACY.md](./PRIVACY.md) 或 <https://tritonplan.cn/privacy.html>。

## 开发

Monorepo 结构：`shared/`（数据模型与冲突逻辑）、`server/`（tritonplan.cn 的 API 服务器，以及 gallery 的文件转换程序）、`web/`（React 排课网站和 gallery）、`extension/`（MV3 扩展）。环境搭建、常用命令与架构说明见 [docs/development.md](./docs/development.md)。

## 安全

发现漏洞请私下报告，方法见 [SECURITY.md](./SECURITY.md)。

## 致谢

在 **Claude AI**——Anthropic 的 **Claude Code**——的协助下构建。

## 免责声明

TritonPlan 是一款**非官方、学生自制的工具**，与 UC San Diego 无隶属关系，未获其授权或认可。它只读取本就已经展示在你自己浏览器里的课程数据；排课网站把你的方案保存在你账号下的服务器上（见 [PRIVACY.md](./PRIVACY.md)）。按**"原样"提供，不作任何担保——使用风险自负**。你需自行负责按照 UCSD 的《可接受使用政策》（Acceptable Use Policy）及所有适用的 UCSD 政策来使用它。

## 许可证

MIT——见 [LICENSE](./LICENSE)。仓库里的第三方内容沿用各自的许可：地图数据来自 UCSD 的公开 GIS 服务和 © OpenStreetMap contributors（ODbL），Inter 字体（SIL OFL 1.1），以及[高程瓦片](./web/public/map/terrain/README.md)。

季节皮肤里的红色小螃蟹是 Clawd，Claude Code 的吉祥物。它属于 Anthropic，不在 MIT 许可范围内：如果你要使用这份代码，请去掉它的图（`web/src/lib/skins/art/clawd.ts`，以及同一文件夹里其他文件用到它的地方）。Anthropic 没有赞助或认可 TritonPlan。
