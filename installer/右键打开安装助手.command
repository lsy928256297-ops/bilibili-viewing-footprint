#!/bin/zsh

set -eu

SCRIPT_DIR="${0:A:h}"
EXTENSION_DIR="$SCRIPT_DIR/extension"
GUIDE="$SCRIPT_DIR/安装说明.html"

if [[ ! -f "$EXTENSION_DIR/manifest.json" ]]; then
  /usr/bin/osascript -e 'display alert "安装包不完整" message "没有找到 extension/manifest.json，请重新解压完整安装包。" as critical'
  exit 1
fi

/usr/bin/open "$GUIDE"
/usr/bin/open -a "Google Chrome" "chrome://extensions"
/usr/bin/open "$EXTENSION_DIR"

/usr/bin/osascript <<'APPLESCRIPT'
display dialog "已为你打开 Chrome 扩展页和 extension 文件夹。\n\n1. 打开右上角“开发者模式”\n2. 点击“加载已解压的扩展程序”\n3. 在文件窗口中选择 extension 文件夹\n\n这个助手只负责打开所需窗口，最终安装仍需你在 Chrome 中确认。" with title "B站观看足迹 · 可选安装助手" buttons {"知道了"} default button "知道了" with icon note
APPLESCRIPT
