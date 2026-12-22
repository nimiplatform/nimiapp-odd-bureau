# 0.1.7

- 网页连接短暂中断时，保留当前照片、已选物件和还没发出的谈判草稿。重连后可继续编辑，再由你决定何时发送。
- 退出、切换账号或失去访问权限时，关闭旧局面并释放照片。上一局尚未完成的保存不会写入新账号。

# 0.1.6

- 在照片探案、故事和语音播放中，缺少模型时可以直接打开 Nimi 中心对应的设置。切换语音后继续当前游戏。
- 在 Nimi 应用库查看奇物局封面、双语玩法介绍和「早餐之后」体验图。

# 0.1.5

- 补全 Nimi App Storefront 展示资料：归入「伙伴与世界（companions-worlds）」分类，提供中英双语产品介绍（`NIMI_APP.md` / `NIMI_APP.en.md`）、标签、核心亮点与 5 组 16:9 真实界面双语素材（游乐场封面、怪机器、罢工谈判、三幕故事会、照片探案）。
- 展示媒体通过聚合媒体包与桌面通用安装包分离分发，不增加本机安装包体积。

# 0.1.4

- 迁移桌面端至 Nimi 共享受管桌面容器（`managed-web` / `desktop-universal` 通用包），保留奇物谜案、怪机器与罢工谈判全部玩法及 Nimi 托管存储存档。

# 0.1.2

升级至公开 npm 的 Nimi SDK `0.24.0-rc.10`、Kit `0.24.0-rc.16` 与 App Tools `0.16.0-rc.10`，接入 Nimi 托管网页入口（`public_slug: odd-bureau`）与受管会话连接，保留桌面端与网页端共享的奇物谜案、声音机关和罢工谈判玩法及 Runtime 存档，并修正声音机关规则补全提示与托管版本化试玩图资源路径。

# 0.1.1

补齐 Windows 生产包作者字段；保持实际照片定位、文本生成、玩法规则与本地进度保存。

## 0.1.0 · Published platform dependencies

Uses public npm SDK 0.21.0, Kit/native 0.19.3, App Tools 0.12.1 and nimi-coding 0.6.5 with frozen registry lockfiles. Local Nimi tarball overrides are removed; Desktop-supervised development and installed Apps use the same published carrier.

# 0.1.0

首次独立发布奇物局。通过 Nimi 公开的照片物件定位、文本生成和语音合成接口完成谜案、音乐机关与物件戏剧；局内照片、线索和进度保存在 App 的托管本地存储。使用发布版 SDK 0.21、Kit 0.19.3 与 App Tools 0.12.1。
