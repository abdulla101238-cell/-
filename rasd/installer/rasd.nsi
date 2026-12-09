; RASD installer — compiled with makensis (works on Windows or Linux).
; Expects the unpacked Windows app in ..\release\win-unpacked (electron-builder --win dir).
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma

!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!define APPNAME "RASD"
!define APPNAME_AR "رصد"
!define COMPANY "Al Hidd Secondary Girls School"
!define EXE "RASD.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\RASD"
!define SRC "..\release\win-unpacked"

Name "${APPNAME} - ${APPNAME_AR}"
OutFile "..\release\RASD-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\RASD"
InstallDirRegKey HKCU "Software\RASD" "InstallDir"
RequestExecutionLevel user
BrandingText "RASD ${VERSION} — ${COMPANY}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "RASD"
VIAddVersionKey "CompanyName" "${COMPANY}"
VIAddVersionKey "FileDescription" "RASD Attendance System Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "${COMPANY}"

!include "MUI2.nsh"
!include "FileFunc.nsh"

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_LANGDLL_ALLLANGUAGES

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"

LangString SecMain ${LANG_ARABIC} "برنامج رصد (مطلوب)"
LangString SecMain ${LANG_ENGLISH} "RASD application (required)"
LangString SecDesktop ${LANG_ARABIC} "اختصار على سطح المكتب"
LangString SecDesktop ${LANG_ENGLISH} "Desktop shortcut"
LangString SecStartup ${LANG_ARABIC} "التشغيل التلقائي عند تشغيل الكمبيوتر"
LangString SecStartup ${LANG_ENGLISH} "Start automatically with Windows"
LangString RunningMsg ${LANG_ARABIC} "سيتم إغلاق برنامج رصد إن كان يعمل لإكمال التثبيت."
LangString RunningMsg ${LANG_ENGLISH} "RASD will be closed if it is running."

Function .onInit
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

Section "!$(SecMain)" SEC_MAIN
  SectionIn RO
  nsExec::Exec 'taskkill /IM ${EXE} /F'
  Sleep 800
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}\*.*"
  File "/oname=$INSTDIR\icon.ico" "..\build\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall RASD.exe"

  CreateDirectory "$SMPROGRAMS\RASD"
  CreateShortcut "$SMPROGRAMS\RASD\RASD - رصد.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\RASD\RASD - Kiosk.lnk" "$INSTDIR\${EXE}" "--kiosk" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\RASD\Uninstall RASD.lnk" "$INSTDIR\Uninstall RASD.exe"

  WriteRegStr HKCU "Software\RASD" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "RASD - رصد (نظام الحضور والانصراف)"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${COMPANY}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall RASD.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

Section "$(SecDesktop)" SEC_DESKTOP
  CreateShortcut "$DESKTOP\RASD - رصد.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico"
SectionEnd

Section /o "$(SecStartup)" SEC_STARTUP
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "RASD" '"$INSTDIR\${EXE}"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM ${EXE} /F'
  Sleep 800
  Delete "$DESKTOP\RASD - رصد.lnk"
  RMDir /r "$SMPROGRAMS\RASD"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "RASD"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "bh.edu.alhidd.rasd"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\RASD"
  RMDir /r "$INSTDIR"
  ; NOTE: user data in %APPDATA%\RASD (database + backups) is intentionally kept.
SectionEnd
