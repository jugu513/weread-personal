# 微信读书 · 个人版

`v1.0.0` · 单文件 · 绿色免安装

把微信读书的界面搬到本地，做一个自己用的读书工具。主程序只有一个 HTML，双击就能读；书、进度、笔记都留在浏览器里。

读书不需要安装，也不需要 Node.js。想用内置 AI 和自动备份，再装 Node.js，双击启动脚本。

![阅读器](screenshots/reader.png)

## 下载

到 [Releases](https://github.com/jugu513/weread-personal/releases/tag/v1.0.0) 下载。

| 你的情况 | 下载 | 怎么用 |
| --- | --- | --- |
| Windows，只想读书 | `weread-personal-v1.0.0.html` | 双击，不用解压 |
| Windows，要 AI / 自动备份 | `weread-personal-v1.0.0.zip` | 解压，装 Node.js，双击 `启动本机转发机.bat` |
| macOS / Linux | `weread-personal-v1.0.0.zip` | 解压，执行 `node relay.js --open` |

`relay.js` 是可选的本机服务，不是构建脚本。压缩包里的文件说明见下。

## 三步开始

1. 下载上面的 HTML，或者解压 zip
2. 双击下载的 HTML（zip 里叫 `微信读书个人版-v1.0.0.html`）
3. 点「导入书籍」，选 TXT、EPUB、Markdown、DOCX、MOBI 等文件

绿色免安装指的是读书部分：没有安装程序，没有构建步骤，也没有运行时依赖。

## 要不要本机服务

| 只读书 | 用 AI / 自动备份 |
| --- | --- |
| 双击 HTML | 装 Node.js，双击 `启动本机转发机.bat` |
| 数据在浏览器 | 数据另存一份到 `data/` |
| 不需要 Node.js | 内置 AI 请求由本机代发 |

本机服务只监听 `127.0.0.1:8794`，关掉窗口就停。不想折腾就只下 HTML，读书功能一点不少。

## 数据与隐私

- 书、进度、笔记默认存在浏览器里，程序不会上传。
- 直接双击 HTML 时，所有本地网页共用同一个存储域，本机其它网页文件理论上能读到这些数据。介意的话用本机服务打开。
- 用问书时，提问、选中片段和相关章节会发给你选的服务商；不用 AI 时正文不出本机。
- 用本机服务时，一份不含密钥的副本会写到 `data/snapshot.json`，换浏览器或清缓存后能恢复。

## 压缩包里都是什么

- 绿色免安装版：`微信读书个人版-v1.0.0.html`。双击就能用。
- 文本对照：`微信读书个人版-v1.0.0.txt`。和 HTML 内容相同，用来比对，不是源码。
- 可选本机服务：`relay.js`。负责 AI 请求代发和 data 备份，不是构建脚本。
- Windows 启动脚本：`启动本机转发机.bat`。
- Windows 停止脚本：`本机转发机-停止.bat`。备用；正常关窗口即可。
- 使用说明：`README.md`、`docs/FAQ.md`。
- 截图：`screenshots/`。删掉不影响使用。
- 许可：`LICENSE`。

## 限制

- 内置免费模型的额度由服务商流控，高峰期可能限流。
- MOBI / AZW3 只支持 PalmDOC；DRM 或 HUFF/CDIC 压缩的会提示先转 EPUB。
- PDF 暂不支持。
- 自动导入文件夹需要 Chrome 或 Edge。
- 本机服务需要 Node.js；不装也能读书。

## 校验、许可、反馈

- 校验：`sha256sum -c --ignore-missing SHA256SUMS.txt`；Windows 用 `certutil -hashfile 文件名 SHA256`。
- 许可：MIT。
- 问题：到 [Issues](https://github.com/jugu513/weread-personal/issues) 提。
- 常见问题：[docs/FAQ.md](docs/FAQ.md)，包括 Windows 拦截、升级、备份。

## 更多截图

![书架](screenshots/shelf.png)

![问书设置](screenshots/ai.png)

## 支持作者

觉得有用，扫码请我喝杯咖啡。程序里也能打开：设置 →「关于」。

<img src="screenshots/support-qr.png" alt="微信收款码" width="260">
