#!/bin/sh
# Run as the unprivileged account that owns the project. No secret is sourced by this script.
set -eu
cd "$(dirname "$0")/.."
node_bin=$(command -v node) || { echo '需要 Node.js 24' >&2; exit 1; }
"$node_bin" -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)' || {
  echo '裸机部署请使用 Node.js 24 或更高版本' >&2
  exit 1
}
"$node_bin" --check backend/server.js
mode=${1:-auto}
if [ "$mode" = auto ]; then
  if command -v pm2 >/dev/null 2>&1; then mode=pm2; else mode=systemd; fi
fi
case "$mode" in
  --check) echo 'Node 版本与服务入口语法检查通过' ;;
  pm2)
    if pm2 describe tuntun-campus >/dev/null 2>&1; then
      pm2 restart tuntun-campus
    else
      pm2 start "$node_bin" --name tuntun-campus --interpreter none --cwd "$PWD" -- --env-file-if-exists=.env backend/server.js
    fi
    ;;
  systemd)
    unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
    unit="$unit_dir/tuntun-campus.service"
    command -v systemctl >/dev/null || { echo '请安装 PM2 或启用 systemd 用户服务' >&2; exit 1; }
    case "$PWD$node_bin" in *'%'*|*'"'*|*'\'*) echo '请使用不含特殊字符的部署路径' >&2; exit 1;; esac
    mkdir -p "$unit_dir"
    if [ ! -e "$unit" ]; then
      (set -C
       printf '%s\n' '[Unit]' 'Description=TUNTUN Campus' 'After=network-online.target' \
         '[Service]' "WorkingDirectory=\"$PWD\"" "ExecStart=\"$node_bin\" --env-file-if-exists=.env backend/server.js" \
         'Restart=on-failure' 'RestartSec=3' 'UMask=0077' '[Install]' 'WantedBy=default.target' > "$unit")
    fi
    systemctl --user daemon-reload
    systemctl --user enable tuntun-campus.service
    systemctl --user restart tuntun-campus.service
    systemctl --user is-active tuntun-campus.service
    ;;
  *) echo '用法: deploy/start-pm2-or-systemd.sh [--check|pm2|systemd]' >&2; exit 2 ;;
esac
