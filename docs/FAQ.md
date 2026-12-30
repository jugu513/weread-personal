# 常见问题

## Windows 提示「已保护你的电脑」

这是 SmartScreen 对从网上下载的脚本的默认拦截，不是报毒。

最省事的做法：右键下载的 zip → 属性 → 勾选「解除锁定」→ 确定，再解压。这样里面的 bat 不会被标记。

已经解压了：双击启动脚本，弹窗里点「更多信息」→「仍要运行」。或者在文件夹地址栏输入 `powershell`，执行：

```powershell
Get-ChildItem -File | Unblock-File
```

## 双击 HTML 没反应

先确认下载的是 `.html` 文件，不是压缩包。还不行就打开 Chrome 或 Edge，把文件拖进窗口。

## 一定要装 Node.js 吗

不用。读书、笔记、搜索、朗读都不需要。

只有想用内置免费模型问书，或者想把数据自动备份到 `data/` 文件夹时，才需要装 Node.js，然后双击 `启动本机转发机.bat`。

## 数据存在哪，怎么备份

默认在浏览器的 localStorage 和 IndexedDB 里。打开「设置 → 数据与目录」，可以导出全部数据；也可以选一个本地文件夹，让书架和正文写成真实文件。

用本机服务打开时，还会在程序目录旁写一份 `data/snapshot.json`，不含密钥。换电脑时把整个 `data/` 拷过去即可。

## 升级到新版本，数据会丢吗

直接双击 HTML：不会。所有 `file://` 页面共用同一个存储域，换文件名或换文件夹仍能读到原来的数据。

用本机服务：数据在 `http://127.0.0.1:8794` 这个地址下，换版本时保持端口不变即可；`data/` 也可以直接复制到新目录。

## 为什么说 file:// 下数据可能被别的网页读到

浏览器把本地 HTML 当作同一个存储域，本机其它网页文件理论上能读到这些数据。程序里也会提示这一点。

如果介意，用本机服务打开。地址变成 `http://127.0.0.1:8794`，数据只属于这个地址。

## 内置免费模型失败或限流

免费额度由服务商流控，高峰期会返回 429。等一会儿再问，或者在「设置 → 问书设置」里换成自己的服务商和密钥。

内置模型只提供基础能力，不适合长文分析。

## 支持哪些格式

TXT、EPUB、Markdown、HTML、DOCX、FB2、MOBI、AZW3、JSON、CSV。

PDF 暂不支持。MOBI / AZW3 只支持 PalmDOC 压缩；带 DRM 或 HUFF/CDIC 压缩的会提示先转 EPUB。

## 怎么确认文件没下载坏

在 Releases 里下载 `SHA256SUMS.txt`，和文件放在同一目录，然后：

```bash
sha256sum -c --ignore-missing SHA256SUMS.txt
```

Windows：

```powershell
certutil -hashfile weread-personal-v1.0.1.zip SHA256
```

结果和 `SHA256SUMS.txt` 里对应的一行一致即可。

## 桌面版怎么用

下载 `weread-personal-v1.0.1-Windows-Green-Portable-Tauri.zip`，解压后双击 `微信读书个人版.exe`。桌面壳自带 Node 运行时，不用另装 Node.js；窗口打开后会自动起本机服务，关窗即停。书、笔记和备份仍在 `data/`，与 zip 版的数据格式一致。

桌面壳需要 Windows 10 1809+ / 11 和 Microsoft Edge WebView2 Runtime。

## 有构建步骤吗，源码在哪

没有构建。`微信读书个人版-v1.0.1.html` 就是成品，也是唯一要改的文件。

`relay.js` 是可选的本机服务，不参与页面构建；`微信读书个人版-v1.0.1.txt` 只是同内容的文本副本，方便比对。

## macOS / Linux 怎么用

解压后执行：

```bash
node relay.js --open
```

浏览器会打开 `http://127.0.0.1:8794/`。没有 Node.js 也可以直接双击 HTML，只是用不了内置 AI 和自动备份。

## 许可

MIT。做点什么都行，留个出处就好。
