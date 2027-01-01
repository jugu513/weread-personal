# 微信读书 · 个人版

一个单文件 HTML 阅读器，约 730 KB。把微信读书的界面搬到本机，双击打开就能读，书和笔记留在浏览器里。

## 下载

| 形态 | 文件 | 怎么用 |
|---|---|---|
| Windows 桌面绿色版 | `weread-personal-v1.0.4-Windows-Green-Portable-Tauri.zip` | 解压双击 `微信读书个人版.exe`，独立窗口，自带 Node 运行时，需 WebView2 |
| 单文件 HTML | `weread-personal-v1.0.4.html` | 浏览器打开，数据存在浏览器里 |
| 完整绿色包 | `weread-personal-v1.0.4.zip` | 解压后双击 HTML；要内置 AI 自动备份或跨域代发时另装 Node.js 并运行 `启动本机转发机.bat` |

三份包里的主程序是同一份 `微信读书个人版-v1.0.4.html`。

![阅读器](screenshots/reader.png)

## 怎么用

点「导入书籍」加入 TXT、EPUB、Markdown、HTML、DOCX、FB2、MOBI、AZW3、JSON、CSV。PDF 暂不支持；MOBI / AZW3 只支持 PalmDOC 压缩。

阅读器有翻页和滚动两种模式，字号、行距、版心、字体、主题都能调，支持竖排和深色。选中正文可划线、写想法、存书摘和加书签，笔记在「想法」页导出成 Markdown。全书和单章搜索支持中文与拼音。朗读默认用浏览器本地语音，离线可用。

![书架](screenshots/shelf.png)

## 本机服务

直接打开 HTML 时，数据存在浏览器的 localStorage 与 IndexedDB，不上传；所有 `file://` 页面共用同一个存储域，介意的话用本机服务打开。

运行 `启动本机转发机.bat`（需 Node.js）会起一个只监听 `127.0.0.1:8794` 的服务：托管页面、代发 AI 请求，把一份不含密钥的快照写到 `data/`。服务只接受本机页面，读写数据和代发请求都要带启动时生成的令牌（`data/.relay-token`）。关掉窗口就停。Windows 桌面版已打包 Node 运行时，不用另装。

## 问书与在线语音

**内置免费模型随时可能失效**：可能限流、报错，也可能某天不能用，不保证长期可用。它只是让装好能试一下；要稳定用，到「设置 → 问书设置」换成自己的服务商和密钥（OpenAI 兼容接口、智谱、Cherry Studio 本机网关等）。

在线朗读的 MiMo 引擎也要自己的密钥，Edge 语音只在 Edge 浏览器可用。使用问书时提问、选中片段和相关章节会发给所选服务商；不用 AI 时正文不出本机。

## 数据与校验

换浏览器或清缓存会丢数据，记得在「设置」里定期导出备份。导出的备份不带密钥，恢复后要重填。

主程序 MD5：`7c645fed82e0fcd5e43d06bb558a1ec9`。Release 里的 `SHA256SUMS.txt` 对应全部下载文件，Windows 可用 `certutil -hashfile 文件名 SHA256` 核对。常见问题见 [docs/FAQ.md](docs/FAQ.md)。

## 文件说明

- `微信读书个人版-v1.0.4.html`：主程序
- `微信读书个人版-v1.0.4.txt`：同内容文本副本
- `relay.js`、`启动本机转发机.bat`、`本机转发机-停止.bat`：可选本机服务
- `docs/FAQ.md`、`LICENSE`、`screenshots/`：说明、许可与截图
- `desktop/tauri/`：Windows 桌面壳源码
- `dev/check.mjs`：交付前自检

## 同一个作者的其它阅读器

- [北风阅读器](https://github.com/jugu513/beifeng-reader)：带可编程能力的多格式离线阅读器
- [纸鸢](https://github.com/jugu513/Paper-Kites)：离线阅读器，AI 助手能调用本机工具

## 求打赏

如果它帮到你，可以请我喝杯奶茶。

<img src="screenshots/support-qr.png" alt="微信收款码" width="220"> <img src="screenshots/support-alipay.jpg" alt="支付宝收款码" width="220">
