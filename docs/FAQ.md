# 常见问题

## Windows 提示「已保护你的电脑」

SmartScreen 对网上下载的脚本默认会拦，不是报毒。

右键下载的 zip → 属性 → 勾「解除锁定」→ 确定，再解压，里面的 bat 就不会被标记。

已经解压了：双击启动脚本，弹窗点「更多信息」→「仍要运行」。或者在文件夹地址栏输入 `powershell`：

```powershell
Get-ChildItem -File | Unblock-File
```

## 双击 HTML 没反应

先确认下载的是 `.html`，不是压缩包。还不行就打开 Chrome 或 Edge，把文件拖进窗口。

## 一定要装 Node.js 吗

不用。读书、笔记、搜索、朗读都不需要。

要用内置免费模型问书，或把数据自动备份到 `data/`，才需要装 Node.js，再双击 `启动本机转发机.bat`。

## 数据存在哪，怎么备份

默认在浏览器的 localStorage 和 IndexedDB 里。打开「设置 → 数据与目录」可导出全部数据，也可以选一个本地文件夹，让书架和正文写成真实文件。

用本机服务打开时，还会在程序目录旁写一份 `data/snapshot.json`，不含密钥。换电脑把整个 `data/` 拷过去。

## 升级到新版本，数据会丢吗

直接双击 HTML：不会。所有 `file://` 页面共用同一个存储域，换文件名或文件夹仍能读到原来的数据。

用本机服务：数据在 `http://127.0.0.1:8794` 这个地址下，换版本时端口不变即可；`data/` 也可以直接复制到新目录。

## 为什么说 file:// 下数据可能被别的网页读到

浏览器把本地 HTML 当作同一个存储域，本机其它网页文件理论上能读到这些数据。程序里也会提示。

介意就用本机服务打开。地址变成 `http://127.0.0.1:8794`，数据只属于这个地址。

## 本机服务会被别的网页调用吗

不会。服务只监听 `127.0.0.1`，只接受本机页面（校验 Host 与 Origin）；每次启动随机生成访问令牌，写在 `data/.relay-token` 并交给同源页面，读写快照和代发请求都要带。别的网站拿不到令牌，读不到书和笔记，也不能拿它当代理。桌面版每次用新的随机端口，令牌也重新生成。

## 内置免费模型失效了怎么办

**它是临时借用的公共额度，随时可能限流、报错或彻底不能用**，不保证长期可用。发布时能用，不代表以后一直能用。

失败、429 或一直转圈，先等一会儿重试；长时间不行，就是额度没了。到「设置 → 问书设置」换成自己的服务商和密钥（OpenAI 兼容接口、智谱、Cherry Studio 本机网关等），其它功能不依赖它。

## 支持哪些格式

TXT、EPUB、Markdown、HTML、DOCX、FB2、MOBI、AZW3、JSON、CSV。

PDF 暂不支持。MOBI / AZW3 只支持 PalmDOC 压缩；带 DRM 或 HUFF/CDIC 压缩的会提示先转 EPUB。

## 怎么确认文件没下载坏

在 Releases 里下载 `SHA256SUMS.txt`，和文件放在同一目录：

```bash
sha256sum -c --ignore-missing SHA256SUMS.txt
```

Windows：

```powershell
certutil -hashfile weread-personal-v1.0.3.zip SHA256
```

结果和 `SHA256SUMS.txt` 里对应的一行一致即可。

## 桌面版怎么用

下载 `weread-personal-v1.0.3-Windows-Green-Portable-Tauri.zip`，解压双击 `微信读书个人版.exe`。桌面壳自带 Node 运行时，不用另装 Node.js；窗口打开自动起本机服务，关窗即停。书、笔记和备份仍在 `data/`，与 zip 版格式一致。

需要 Windows 10 1809+ / 11 和 Microsoft Edge WebView2 Runtime。

## 有构建步骤吗，源码在哪

没有构建。`微信读书个人版-v1.0.3.html` 就是成品，也是唯一要改的文件。

`relay.js` 是可选的本机服务，不参与页面构建；`微信读书个人版-v1.0.3.txt` 是同内容文本副本。页面里内嵌了一份 `relay.js` 供「下载本机服务」用，改完 `relay.js` 要同步进 HTML。`node dev/check.mjs` 会检查两者一致、版本号和 HTML / TXT 是否相同。

## macOS / Linux 怎么用

解压后执行：

```bash
node relay.js --open
```

浏览器会打开 `http://127.0.0.1:8794/`。没有 Node.js 也可以直接双击 HTML，只是用不了内置 AI 和自动备份。

## 许可

MIT。做点什么都行，留个出处就好。
