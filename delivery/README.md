# Windows 离线启动器

面向主办方的是两份中文说明与免安装的 MeowLotto.exe。技术人员按以下步骤重建。
这是静态资源启动器，名单和结果仍由网页在当前浏览器本地管理。
固定入口 http://127.0.0.1:48173/ ，明确不使用 localhost、随机端口或 0.0.0.0。

## 构建

1. 先在项目根完成网页构建，确认 dist/ 中只有预期的正式静态文件。
2. 准备 Python 3.9+ 与 Go 1.22+。构建使用 Python 和 Go 标准库，不拉取第三方模块。
3. 在项目根运行：
   python3 delivery/build.py --out ../meow-offline-win64
   Windows 构建机可把 python3 换为 py -3。若 go 不在 PATH，可追加 --go 编译器的完整路径。
4. 输出目录必须为空或不存在。发布整个输出目录，含 EXE、中文说明和许可证。
   若发版增加了静态文件，先人工检查，再同步更新 build.py 内的 RELEASE 名单与 main.go 的 MIME 映射。
   永远不要把名单、测试数据、浏览器配置、聊天材料或密钥放入构建清单。
5. 构建会执行路由和本机 HTTP 测试；检查生成文件为 PE x64 并含逐字节匹配的页面。
   构建机测试不代替现场 Windows 机器、浏览器、设备策略、显卡、投影和音频联调。

## 检查与支持

- MeowLotto.exe --check 仅打印内嵌 index.html 的 SHA-256 后退出。
  PowerShell: Get-FileHash .\dist\index.html -Algorithm SHA256
- MeowLotto.exe --no-browser 启动静态服务但不打开浏览器。窗口按 Ctrl+C 停止。
- PowerShell: Get-FileHash .\MeowLotto.exe -Algorithm SHA256
  校验值用于核对构建及传输完整性，不等同于代码签名，也不代表单位允许执行。
- Windows 浏览器拉起通过 ShellExecuteW 打开常量 URL。不写注册表、不提权、
  不安装自启动服务、不扫同目录文件、不访问名单或业务数据。服务不接收上传。
- 浏览器内数据不加密备份，也不经过启动器。请用活动专属的电脑账号和浏览器用户。
  同一机器上的其他程序仍可能占用同一端口；警惕来源不明的本机网页和伪造的同源应用。
- 构建目录由脚本临时创建，写入白名单静态副本用于 go:embed；不要直接在本目录手动 go build。
