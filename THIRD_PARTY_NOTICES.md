# 第三方声明

仓库只包含 agy 命令行管理台。运行时只用 Node.js 自带的模块，不打包第三方代码，也不需要 `npm install`。

- 参考费用按各模型公开的 API 价格估算，价格表在 `meter-cli-usage.js`，只作参考，不代表实际扣费。
- 额度来自 `agy usage --json`，账号登录和切换通过 agy 自己的命令和凭据文件完成。

桌面客户端（Antigravity 补丁、界面汉化、上下文解锁等）和它采用的第三方组件、对应许可，保留在提交 `6c9b52b` 里，见那个版本的 `THIRD_PARTY_NOTICES.md`。贡献者名单见 [CONTRIBUTORS.md](CONTRIBUTORS.md)。
