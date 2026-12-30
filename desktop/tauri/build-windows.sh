#!/usr/bin/env bash
# 在装有 Rust 与 mingw-w64 的机器上交叉编译 Windows 桌面壳。
set -e
rustup target add x86_64-pc-windows-gnu
cargo build --release --target x86_64-pc-windows-gnu
cp target/x86_64-pc-windows-gnu/release/weread-desktop.exe ../../微信读书个人版.exe
