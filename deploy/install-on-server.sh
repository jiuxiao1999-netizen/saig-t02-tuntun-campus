#!/usr/bin/env bash
# Legacy IP-mode installer only. Never use on the Caddy production instance.
set +x
set -euo pipefail
die() { echo "$*" >&2; exit 1; }
[[ $(uname -s) == Linux && $EUID == 0 ]] || die '请在 Linux 服务器上用 sudo 执行。'
app=/opt/tuntun-campus
runtime=/opt/tuntun-node
service=tuntun-campus
cd "$app"
[[ -f backend/server.js ]] || die '部署包不完整。'
ip=${1:-${TUNTUN_PUBLIC_IP:-}}
if [[ -z $ip && -t 0 ]]; then read -r -p '腾讯云公网 IPv4：' ip; fi
[[ $ip =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || die '请传入腾讯云公网 IPv4。'
for octet in ${ip//./ }; do
  [[ $octet =~ ^(0|[1-9][0-9]{0,2})$ && $octet -le 255 ]] || die 'IPv4 地址无效。'
done
command -v systemctl >/dev/null || die '需要使用 systemd 的 Linux 主机。'
umask 022
unit=/etc/systemd/system/tuntun-campus.service
[[ ! -L data && ! -L .env ]] || die '持久化目录或配置文件不应为链接。'
check_health() {
  local deadline=$((SECONDS + $1)) health
  while (( SECONDS < deadline )); do
    if systemctl is-active --quiet "$service" &&
      health=$(curl -fsS --noproxy '*' --max-time 1 http://127.0.0.1:8745/api/health 2>/dev/null) &&
      [[ $health == *'"status":"ok"'* && $health == *'"llm_status":'* ]]; then
      echo "应用回环健康检查通过。正式服务仅使用 https://tuntun.wcy0926lzy.com/app"
      echo '模型预热状态请另查 /api/health。'
      return
    fi
    sleep 0.1
  done
  die "$1 秒内未通过健康检查，请查看 sudo journalctl -u tuntun-campus -n 50。"
}
# Reuse the installed unit and its exact runtime, user, environment and data path.
if [[ -s .env && -f $unit ]]; then
  systemctl restart "$service"
  check_health 5
  exit 0
fi
[[ ${2:-} != hot ]] || die '远端配置或服务发生变化，已停止热更新。'
[[ -f .env.example ]] || die '首次安装缺少配置示例。'
if ! command -v curl >/dev/null || ! command -v xz >/dev/null || ! command -v useradd >/dev/null; then
  if command -v apt-get >/dev/null; then
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates xz-utils passwd
  elif command -v dnf >/dev/null; then
    dnf install -y curl ca-certificates xz shadow-utils
  elif command -v yum >/dev/null; then
    yum install -y curl ca-certificates xz shadow-utils
  else
    die '请先安装 curl、CA 证书、xz 和 useradd。'
  fi
fi

node_ok() {
  [[ $1 == /* && -x $1 && $1 != /root/* && $1 != /home/* ]] &&
    "$1" -e "require('node:sqlite')" >/dev/null 2>&1 &&
    "$1" --env-file-if-exists=/dev/null -e '' >/dev/null 2>&1
}
download() {
  curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 --connect-timeout 8 --max-time 120 "$1" -o "$2"
}
install_node() {
  local arch mirror archive sha entry
  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) die '目前只提供 x86_64 和 arm64 的 Node 24 安装包。' ;;
  esac
  install -d -m 755 "$runtime" "$runtime/cache"
  cd "$runtime/cache"
  for mirror in https://npmmirror.com/mirrors/node/latest-v24.x https://registry.npmmirror.com/-/binary/node/latest-v24.x; do
    download "$mirror/SHASUMS256.txt" SHASUMS256.txt || continue
    entry=$(awk -v arch="$arch" '$2 ~ ("^node-v24[.][0-9]+[.][0-9]+-linux-" arch "[.]tar[.]xz$") {print $1, $2; exit}' SHASUMS256.txt)
    [[ -n $entry ]] || continue
    sha=${entry%% *}
    archive=${entry#* }
    [[ $sha =~ ^[a-fA-F0-9]{64}$ ]] || continue
    echo "下载并校验 $archive"
    download "$mirror/$archive" node.tar.xz || continue
    printf '%s  node.tar.xz\n' "$sha" | sha256sum -c - || die 'Node 安装包校验失败，已停止。'
    tar -xJf node.tar.xz --strip-components=1 --no-same-owner -C "$runtime"
    cd "$app"
    return
  done
  die '国内镜像下载失败，请检查网络或预装支持 node:sqlite 的 Node 24。'
}
node_bin=$(command -v node || true)
if ! node_ok "$node_bin"; then
  node_bin=$runtime/bin/node
  if ! node_ok "$node_bin"; then install_node; fi
fi
node_ok "$node_bin" || die 'Node 或 node:sqlite 无法运行，请检查系统架构和 glibc 版本。'
"$node_bin" --check backend/server.js
echo "Node $("$node_bin" -v) · node:sqlite 可用"

if ! id -u "$service" >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --home-dir "$app/data" --shell /sbin/nologin "$service"
fi
install -d -o "$service" -g "$service" -m 700 "$app/data"
if [[ ! -e .env ]]; then
  # Read only on the remote TTY. Never source a config or put the value in argv.
  secret=''
  if [[ -t 0 ]]; then
    read -r -s -p '首次部署，输入 DeepSeek API Key（隐藏输入，回车跳过）：' secret
    printf '\n'
  fi
  [[ -z $secret || $secret =~ ^[A-Za-z0-9_.-]+$ ]] || die '输入格式有误，请检查是否含空格等字符。'
  (
    umask 077
    while IFS= read -r line || [[ -n $line ]]; do
      if [[ $line == DEEPSEEK_API_KEY= ]]; then printf 'DEEPSEEK_API_KEY=%s\n' "$secret"
      else printf '%s\n' "$line"; fi
    done < .env.example > .env
  )
  unset secret
fi
chmod 600 .env
chown "$service:$service" .env
cat > "$unit" <<UNIT
[Unit]
Description=TUNTUN Campus
After=network-online.target
Wants=network-online.target

[Service]
User=$service
Group=$service
WorkingDirectory=$app
Environment=HOST=0.0.0.0
Environment=PORT=8745
Environment=TUNTUN_PUBLIC_IP=$ip
Environment=TUNTUN_DATA_DIR=$app/data
ExecStart=$node_bin --env-file-if-exists=.env backend/server.js
Restart=always
RestartSec=2
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=$app/data

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
active=0
if systemctl is-active --quiet "$service"; then active=1; fi
systemctl enable --now "$service"
if (( active )); then systemctl restart "$service"; fi

check_health 15
echo '此旧版安装不配置 HTTPS。请勿公开 8745，正式站点沿用既有 Caddy。'
