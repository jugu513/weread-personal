# 微信读书个人版桌面壳（Tauri 2）

Windows 绿色免安装版用的桌面壳，负责起本机服务、开 WebView2 窗口、管理数据目录和退出清理，不改变 `微信读书个人版-v1.0.3.html` 的应用逻辑。

目录布局（与绿色包内一致）：

```text
微信读书个人版/
  微信读书个人版.exe        本壳编译产物
  WebView2Loader.dll        WebView2 加载器
  app/
    index.html             主程序
    relay.js               本机服务
    runtime/node/          自带 Node.js 运行时
  data/                    书、笔记、快照与 WebView2 本地存储
```

启动顺序：解析数据目录（`WR_DATA_DIR` → `app/data-dir.txt` → `exe/data`）→ 检查 `data/app-data` 可写 → 单实例检查 → 分配回环端口 → 启动 `app/runtime/node/node.exe app/relay.js`（`WR_RELAY_PORT`、`WR_DATA_DIR`）→ 轮询 `/api/boot` 直到 `service: weread-personal` → 打开 `http://127.0.0.1:<port>/index.html`，WebView2 用户目录设为 `data/app-data`。子进程挂在 Windows Job Object 上，父进程退出或崩溃时一起结束。

编译：

```bash
./build-windows.sh    # 需要 Rust + x86_64-pc-windows-gnu + mingw-w64
```

产物 `weread-desktop.exe` 改名为 `微信读书个人版.exe`，连同 `WebView2Loader.dll` 放进绿色包根目录。图标用 `icons/icon.ico`。


绿色包内的 `README.md`、`使用说明.md`、`data/说明.txt` 取自本目录 `pkg/`；打包时把 `app/index.html` 换成当前版本的主程序、`app/relay.js` 换成仓库根的同名文件，再连同 `app/runtime/node/` 一起压成 zip。本机服务 v3 的随机令牌写入 `data/.relay-token`，壳只轮询 `/api/boot`，不需要改代码即可配合。
