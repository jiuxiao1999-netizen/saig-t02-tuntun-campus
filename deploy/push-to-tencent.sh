#!/usr/bin/env bash
# Legacy IP-mode deployment only. See HOT_UPDATE_GUIDE.md for the HTTPS site.
# Run on the Mac. Only regular, explicitly selected project files go over SSH.
set -euo pipefail
cd "$(dirname "$0")/.."
target=${1:-}
ip=${target#*@}
if [[ $# != 1 || ! $target =~ ^[a-zA-Z_][a-zA-Z0-9_-]*@([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
  echo '用法：bash deploy/push-to-tencent.sh <user@腾讯云公网IPv4>' >&2
  exit 2
fi
for octet in ${ip//./ }; do
  [[ $octet =~ ^(0|[1-9][0-9]{0,2})$ && $octet -le 255 ]] || { echo 'IPv4 地址无效' >&2; exit 2; }
done
for entry in package.json .env.example backend frontend docs scripts deploy deploy/install-on-server.sh; do
  [[ -e $entry && ! -L $entry ]] || { echo "部署文件缺失或为链接：$entry" >&2; exit 1; }
done

# Reuse one authenticated connection. The manifest contains only public runtime
# sources and assets. Never compare a database, dotfile or a local credential.
work=$(mktemp -d /tmp/tuntun-push.XXXXXXXX)
socket=$work/control
conn=(ssh -o ControlMaster=auto -o ControlPersist=10s -o "ControlPath=$socket")
finish_push() {
  if [[ -S $socket ]]; then ssh -S "$socket" -O exit "$target" >/dev/null 2>&1 || true; fi
  /usr/bin/trash "$work"
}
trap finish_push EXIT

runtime_files() {
  find "$@" \
    \( -name '.*' -o -name data -o -name ios-app -o -name tests -o -name node_modules \
       -o -name auth -o -name private-vault -o -name '*.db*' -o -name '*.sqlite*' \
       -o -name '*.pem' -o -name '*.key' -o -name '*.log' -o -name test-report.json \) -prune \
    -o -type f -print0
}
"${conn[@]}" -T "$target" '
  set -eu
  app=/opt/tuntun-campus
  if [ -s "$app/.env" ] && [ -f /etc/systemd/system/tuntun-campus.service ]; then
    cd "$app"
    test ! -L .env && test ! -L data || exit 1
    echo hot
    find backend frontend \( -name ".*" -o -name data -o -name node_modules -o -name tests \
      -o -name auth -o -name private-vault -o -name "*.db*" -o -name "*.sqlite*" \
      -o -name "*.pem" -o -name "*.key" -o -name "*.log" -o -name test-report.json \) -prune \
      -o -type f -exec sha256sum -- {} +
  else
    echo install
  fi
' > "$work/manifest"
mode=$(head -n 1 "$work/manifest")
case "$mode" in
  hot)
    echo '已有配置，增量更新前后端。'
    runtime_files backend frontend | xargs -0 shasum -a 256 > "$work/local"
    # File names come exclusively from the local allowlist, never from the server.
    while IFS= read -r line; do
      if ! grep -Fqx -- "$line" "$work/manifest"; then
        printf '%s\0' "${line#*  }"
      fi
    done < "$work/local" > "$work/files"
    printf '%s\0' deploy/install-on-server.sh >> "$work/files"
    ;;
  install)
    { printf '%s\0' package.json .env.example; runtime_files backend frontend docs scripts deploy; } > "$work/files"
    ;;
  *) echo '远端检查异常，未更新。' >&2; exit 1 ;;
esac
echo "正在上传到 $ip …"
COPYFILE_DISABLE=1 tar -cf - --null -T "$work/files" | gzip -c | "${conn[@]}" -T "$target" '
  set -eu
  umask 077
  mkdir -p "$HOME/.cache/tuntun-campus"
  cd "$HOME/.cache/tuntun-campus"
  cat > upload.tar.gz
  gzip -t upload.tar.gz
'
"${conn[@]}" -t "$target" "
  set -eu
  umask 022
  elevate=sudo
  if [ \$(id -u) = 0 ]; then elevate=; fi
  app=/opt/tuntun-campus
  \$elevate install -d -m 755 \$app
  \$elevate tar -xzf \"\$HOME/.cache/tuntun-campus/upload.tar.gz\" -C \$app --no-same-owner --no-same-permissions
  \$elevate bash /opt/tuntun-campus/deploy/install-on-server.sh '$ip' '$mode'
"
