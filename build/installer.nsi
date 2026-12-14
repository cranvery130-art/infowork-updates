; 정보업무 프로그램 설치 파일 (관리자 권한 없이 내 계정에 설치)
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define APPNAME "정보업무 프로그램"
!define EXENAME "InfoWork.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\InfoWork"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!ifndef SRCDIR
  !define SRCDIR "..\dist\win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\dist\InfoWork-Setup-${VERSION}.exe"
!endif

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\InfoWork"
InstallDirRegKey HKCU "Software\InfoWork" "InstallDir"
BrandingText "${APPNAME} ${VERSION}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
Var IsUpdate
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${APPNAME} 설치"
!define MUI_WELCOMEPAGE_TEXT "학교 정보업무 관리대장(휴대용·분리 저장매체 등록, 점검대장, 반출·입 대장, 불용처리·재사용 확인서)을 PC에서 쓰고 인쇄하는 프로그램이에요.$\r$\n$\r$\n관리자 권한 없이 지금 로그인한 계정에 설치돼요. 기록은 이 PC 안에만 저장되고 인터넷으로 보내지 않아요.$\r$\n$\r$\n만든 곳: 양쌤스튜디오 (yangssaem.com)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "지금 실행하기"

!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfUpdate
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfUpdate
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_KOREAN} "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileDescription" "${APPNAME} 설치"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_KOREAN} "LegalCopyright" "© 2026 양쌤스튜디오 (yangssaem.com)"
VIAddVersionKey /LANG=${LANG_KOREAN} "CompanyName" "양쌤스튜디오"

; 프로그램 안에서 "업데이트"로 실행하면(/UPDATE) 처음 안내·폴더 고르기 화면을 건너뛰고 지금 설치된 곳에 덮어써요.
Function .onInit
  StrCpy $IsUpdate "0"
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/UPDATE" $R1
  IfErrors +2
    StrCpy $IsUpdate "1"
FunctionEnd

Function SkipIfUpdate
  StrCmp $IsUpdate "1" 0 +2
    Abort
FunctionEnd

; 설치 폴더 이름은 꼭 InfoWork로 끝나야 해요 (지울 때 다른 폴더를 건드리지 않게)
Function .onVerifyInstDir
  StrCpy $0 $INSTDIR "" -8
  StrCmp $0 "InfoWork" +2
    Abort
FunctionEnd

Section "Install"
  ; 프로그램이 아직 닫히는 중이면 최대 20초 기다려요 (기록 폴더는 건드리지 않아요).
  StrCpy $R2 0
  waitclose:
    IfFileExists "$INSTDIR\${EXENAME}" 0 closed
    ClearErrors
    FileOpen $R3 "$INSTDIR\${EXENAME}" a
    IfErrors 0 opened
    IntOp $R2 $R2 + 1
    IntCmp $R2 20 0 0 askclose
    DetailPrint "프로그램이 닫히기를 기다려요..."
    Sleep 1000
    Goto waitclose
  askclose:
    MessageBox MB_RETRYCANCEL "정보업무 프로그램이 아직 켜져 있어요. 프로그램을 닫고 [다시 시도]를 눌러 주세요." IDRETRY 0 IDCANCEL cancelinst
    StrCpy $R2 0
    Goto waitclose
  cancelinst:
    Abort "설치를 멈췄어요. 기록은 그대로예요."
  opened:
    FileClose $R3
  closed:
  SetOutPath "$INSTDIR"
  File /r "${SRCDIR}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXENAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME} 제거.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}"
  WriteRegStr HKCU "Software\InfoWork" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\${EXENAME}"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; 프로그램만 지우고, 기록(%APPDATA%\정보업무 프로그램)은 남겨 둬요.
  StrCpy $0 $INSTDIR "" -8
  StrCmp $0 "InfoWork" 0 +2
    RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKCU "${REGKEY}"
  DeleteRegKey HKCU "Software\InfoWork"
  MessageBox MB_OK "프로그램을 지웠어요. 기록 파일은 %APPDATA%\${APPNAME} 폴더에 그대로 남아 있어요. 다시 설치하면 이어서 쓸 수 있어요."
SectionEnd
