#!/usr/bin/env bash
# Кладёт ядро Xray-core для Windows в resources/bin/xray.exe.
# Версия закреплена в файле XRAY_VERSION — та же, что у мак-версии; другую
# можно передать аргументом: v26.10.21
set -euo pipefail

REPO="XTLS/Xray-core"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TAG="${1:-$(tr -d '[:space:]' < "${ROOT}/XRAY_VERSION")}"
DEST="${ROOT}/resources/bin"
mkdir -p "$DEST"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Скачиваю Xray ${TAG} для Windows x64..." >&2
curl -fsSL "https://github.com/${REPO}/releases/download/${TAG}/Xray-windows-64.zip" -o "$TMP/xray.zip"
# Archive checksum from the official GitHub release metadata.
EXPECTED="$(awk -v tag="$TAG" '$1 == tag && $2 == "Xray-windows-64.zip" {print $3}' "$ROOT/XRAY_SHA256")"
[[ "$EXPECTED" =~ ^[0-9a-f]{64}$ ]] || { echo "No pinned SHA-256 for $TAG; update XRAY_SHA256." >&2; exit 1; }
if command -v sha256sum >/dev/null 2>&1; then
  printf '%s  %s\n' "$EXPECTED" "$TMP/xray.zip" | sha256sum -c -
elif command -v shasum >/dev/null 2>&1; then
  printf '%s  %s\n' "$EXPECTED" "$TMP/xray.zip" | shasum -a 256 -c -
else
  echo 'No SHA-256 verification tool found.' >&2
  exit 127
fi
if command -v unzip >/dev/null 2>&1; then
  unzip -o -q "$TMP/xray.zip" -d "$TMP/x"
elif command -v powershell.exe >/dev/null 2>&1 && command -v cygpath >/dev/null 2>&1; then
  # Git Bash на Windows может поставляться без unzip.
  XRAY_ZIP="$(cygpath -w "$TMP/xray.zip")" XRAY_DEST="$(cygpath -w "$TMP/x")" \
    powershell.exe -NoProfile -NonInteractive -Command '$ErrorActionPreference = "Stop"; Expand-Archive -LiteralPath $env:XRAY_ZIP -DestinationPath $env:XRAY_DEST'
else
  echo 'Для распаковки Xray нужен unzip или Windows PowerShell.' >&2
  exit 127
fi
cp "$TMP/x/xray.exe" "$DEST/xray.exe"
cp "$TMP/x/LICENSE" "$DEST/xray-LICENSE.txt"
echo "Готово: $DEST/xray.exe"
