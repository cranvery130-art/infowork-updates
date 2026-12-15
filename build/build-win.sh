#!/usr/bin/env bash
# 윈도우용 파일 만들기 (리눅스·맥에서도 wine 없이 돼요)
#  1) 바로 실행판(Portable .exe)  2) 설치 파일(Setup .exe)  3) 브라우저판(.html)
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
npx electron-builder --win portable --x64
NSIS=$(ls -d ~/.cache/electron-builder/nsis/nsis-3* | head -1)
if [ -x "$NSIS/linux/makensis" ]; then MAKENSIS="$NSIS/linux/makensis"; else MAKENSIS=makensis; fi
(cd build && NSISDIR="$NSIS" "$MAKENSIS" -V2 -INPUTCHARSET UTF8 -DVERSION="$VERSION" installer.nsi)
node build/build-single.js
ls -la dist/*.exe dist/*.html
# 자동 업데이트용 확인 값 (깃허브 릴리스에 설치 파일과 함께 올려요)
(cd dist && sha256sum "InfoWork-Setup-$VERSION.exe" > SHA256SUMS.txt && cat SHA256SUMS.txt)
