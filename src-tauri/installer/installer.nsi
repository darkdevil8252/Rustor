; Derived from tauri-bundler 2.11.1's installer.nsi (MIT OR Apache-2.0).
; Keep in sync with the bundled template when upgrading tauri-bundler so install
; and uninstall logic remains compatible.
Target {{installer_target}}
Unicode {{unicode}}
ManifestDPIAware true
; Add in `dpiAwareness` `PerMonitorV2` to manifest for Windows 10 1607+ (note this should not affect lower versions since they should be able to ignore this and pick up `dpiAware` `true` set by `ManifestDPIAware true`)
; Currently undocumented on NSIS's website but is in the Docs folder of source tree, see
; https://github.com/kichik/nsis/blob/5fc0b87b819a9eec006df4967d08e522ddd651c9/Docs/src/attributes.but#L286-L300
; https://github.com/tauri-apps/tauri/pull/10106
ManifestDPIAwareness PerMonitorV2

!if "{{compression}}" == "none"
  SetCompress off
!else
  ; Set the compression algorithm. We default to LZMA.
  SetCompressor /SOLID "{{compression}}"
!endif

; Keep above !include to stay ahead of any plugin command
; see https://github.com/tauri-apps/tauri/pull/15422#discussion_r3289239624
{{#if signed_plugins_path}}
!addplugindir "{{signed_plugins_path}}"
{{else}}
{{#each additional_plugins_paths}}
!addplugindir "{{this}}"
{{/each}}
{{/if}}

!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "Win\RestartManager.nsh"
!include "StrFunc.nsh"
${StrCase}
${StrLoc}

; The tauri directory, i.e. the one holding `tauri.conf.json`. Defined here
; rather than with the other defines below because the installer hooks are
; included on the next line and a hook can only use what is already defined,
; and pointing at a file kept next to the config is what a hook needs it for:
;   !define MUI_UNICON "${TAURIDIR}\nsis\uninstall.ico"
{{#if tauri_dir}}
!define TAURIDIR "{{tauri_dir}}"
{{/if}}

{{#if installer_hooks}}
!include "{{installer_hooks}}"
{{/if}}

!define MANUFACTURER "{{manufacturer}}"
!define PRODUCTNAME "{{product_name}}"
!define VERSION "{{version}}"
!define VERSIONWITHBUILD "{{version_with_build}}"
!define HOMEPAGE "{{homepage}}"
!define INSTALLMODE "{{install_mode}}"
!define LICENSE "{{license}}"
!define INSTALLERICON "{{installer_icon}}"
!define SIDEBARIMAGE "{{sidebar_image}}"
!define HEADERIMAGE "{{header_image}}"
!define UNINSTALLERICON "{{uninstaller_icon}}"
!define UNINSTALLERHEADERIMAGE "{{uninstaller_header_image}}"
!define MAINBINARYNAME "{{main_binary_name}}"
!define MAINBINARYSRCPATH "{{main_binary_path}}"
!define BUNDLEID "{{bundle_id}}"
!define COPYRIGHT "{{copyright}}"
!define OUTFILE "{{out_file}}"
!define ARCH "{{arch}}"
!define ALLOWDOWNGRADES "{{allow_downgrades}}"
!define DISPLAYLANGUAGESELECTOR "{{display_language_selector}}"
!define INSTALLWEBVIEW2MODE "{{install_webview2_mode}}"
!define WEBVIEW2INSTALLERARGS "{{webview2_installer_args}}"
!define WEBVIEW2BOOTSTRAPPERPATH "{{webview2_bootstrapper_path}}"
!define WEBVIEW2INSTALLERPATH "{{webview2_installer_path}}"
!define MINIMUMWEBVIEW2VERSION "{{minimum_webview2_version}}"
!define WINDOWSUNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define UNINSTKEY "${WINDOWSUNINSTKEY}\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "{{uninstaller_sign_cmd}}"
!define ESTIMATEDSIZE "{{estimated_size}}"
!define STARTMENUFOLDER "{{start_menu_folder}}"

# additional plugins
;
; Keep above the includes below, they use plugin commands
!addplugindir "${ADDITIONALPLUGINSPATH}"

; Command line arguments without the executable path
Var InstallerArgs

; Command line flags, set to 1 when the flag was passed to the installer
Var PassiveMode    ; /P
Var UpdateMode     ; /UPDATE
Var NoShortcutMode ; /NS

; Start menu folder picked in the start menu page,
; also used by the uninstaller to find the shortcut to delete
Var AppStartMenuFolder

; Uninstall registry key of a previous WiX installation,
; empty when we are not migrating away from WiX
Var WixUninstallKey

; Install directory of a previous installation, read from the registry
Var PreviousInstallDir

; Main binary name of a previous installation, read from the registry.
; We used to use the product name as main binary name,
; so this is not necessarily `${MAINBINARYNAME}.exe`
Var OldMainBinaryName

Var ExistingInstallDetected
Var ExistingNsisInstallDetected
Var InstallStarted
Var InstallCommitted
Var RollbackSafe
Var InstallDirectoryHadContents
Var UpgradeBackupDir
Var PreviousDisplayVersion
Var PreviousEstimatedSize
Var PreviousMainBinaryName
Var CreateDesktopShortcut
Var CreateStartMenuShortcut
Var AdditionalTasksDialog
Var DesktopShortcutCheckbox
Var StartMenuShortcutCheckbox
Var ReadyDialog

; Install directory passed with `/D=`, empty if there is none.
; Kept because `MULTIUSER_INIT` overwrites $INSTDIR when install mode is `both`
Var CmdLineInstallDir

; Version of a previous installation, empty if there is none
Var ExistingVersion

; How ${VERSION} compares to the version of a previous installation,
; 0 if equal, 1 if we are upgrading and -1 if we are downgrading
Var VersionCompareResult

; Macros and variables only, with no instructions and no dependency on installer
; state, so that they stay safe to include from anywhere in a template
!include "console.nsh"
!include "context.nsh"
!include "dpi.nsh"
!include "process.nsh"
!include "shell.nsh"

; Functions built on top of the macros above
!include "shortcuts.nsh"

Name "${PRODUCTNAME}"
BrandingText "${COPYRIGHT}"
OutFile "${OUTFILE}"

; We don't actually use this value as default install path,
; it's just for nsis to append the product name folder in the directory selector
; https://nsis.sourceforge.io/Reference/InstallDir
!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${PRODUCTNAME}"
VIAddVersionKey "CompanyName" "${MANUFACTURER}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME} Installer"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

; Uninstaller signing command
!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

; Handle install mode, `perUser`, `perMachine` or `both`
!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif

!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif

!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION SetMultiUserInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

; Installer icon, unless an installer hook already defined one
!if "${INSTALLERICON}" != ""
  !ifndef MUI_ICON
    !define MUI_ICON "${INSTALLERICON}"
  !endif
!endif

!define MUI_BGCOLOR "111823"
!define MUI_TEXTCOLOR "F3F4F6"
!define MUI_LICENSEPAGE_BGCOLOR "FFFFFF"
!define MUI_LICENSEPAGE_TEXTCOLOR "111823"
!define MUI_DIRECTORYPAGE_BGCOLOR "FFFFFF"
!define MUI_DIRECTORYPAGE_TEXTCOLOR "111823"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP_NOSTRETCH
!define MUI_HEADERIMAGE_UNBITMAP_NOSTRETCH
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_COMPONENTSPAGE_TEXT_TOP "Rustor installs the editor and its required Windows runtime."
!define MUI_WELCOMEPAGE_TITLE "Welcome to Rustor Setup"
!define MUI_WELCOMEPAGE_TEXT "Install Rustor, a focused code editor for Windows.$\r$\n$\r$\nThis wizard will guide you through installation and help you choose optional shortcuts."
!define MUI_FINISHPAGE_TITLE "Rustor is ready"
!define MUI_FINISHPAGE_TEXT "Rustor has been installed successfully."
!define MUI_FINISHPAGE_RUN_TEXT "Launch Rustor"
!define MUI_INSTFILESPAGE_COLORS "111823 FFFFFF"

; Installer sidebar image
!if "${SIDEBARIMAGE}" != ""
  !define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBARIMAGE}"
!endif

; Enable header images for installer and uninstaller pages when either image is configured.
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!else if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!endif

; Installer header image
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_BITMAP "${HEADERIMAGE}"
!endif

; Uninstaller header image
!if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_UNBITMAP "${UNINSTALLERHEADERIMAGE}"
!endif

; Uninstaller icon, unless an installer hook already defined one
!if "${UNINSTALLERICON}" != ""
  !ifndef MUI_UNICON
    !define MUI_UNICON "${UNINSTALLERICON}"
  !endif
!endif

; Define registry key to store installer language
!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; Installer pages, must be ordered as they appear
; 1. Welcome Page
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorWelcomePageShow
!insertmacro MUI_PAGE_WELCOME

; 2. License Page (if defined)
!if "${LICENSE}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorLicensePageShow
  !insertmacro MUI_PAGE_LICENSE "${LICENSE}"
!endif

; 3. Install mode (if it is set to `both`)
!if "${INSTALLMODE}" == "both"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !insertmacro MULTIUSER_PAGE_INSTALLMODE
!endif

; 4. Custom page to ask user if he wants to reinstall/uninstall
;    only if a previous installation was detected
!include "${TAURIDIR}\installer\pages\reinstall.nsh"
Page custom PageReinstall PageLeaveReinstall

; 5. Choose install directory page
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE RecordInstallDirectoryState
!define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorDirectoryPageShow
!insertmacro MUI_PAGE_DIRECTORY

; 6. Required components page
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorComponentsPageShow
!insertmacro MUI_PAGE_COMPONENTS

; 7. Additional tasks page
Page custom PageAdditionalTasks PageLeaveAdditionalTasks

; 8. Start menu shortcut page, shown only when requested
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipStartMenuPage
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorStartMenuPageShow
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; 9. Ready to install page
Page custom PageReady

; 10. Installation page
!insertmacro MUI_PAGE_INSTFILES

; 11. Finish page
;
; Don't auto jump to finish page after installation page,
; because the installation page has useful info that can be used debug any issues with the installer.
!define MUI_FINISHPAGE_NOAUTOCLOSE
; Show run app after installation.
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION RunMainBinary
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_PAGE_CUSTOMFUNCTION_SHOW RustorFinishPageShow
; Allow hooks to `!undef` or redefine the finish page defines above
!ifmacrodef NSIS_HOOK_PREFINISHPAGE
  !insertmacro NSIS_HOOK_PREFINISHPAGE
!endif
!insertmacro MUI_PAGE_FINISH

Function RunMainBinary
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
FunctionEnd

; Uninstaller Pages
; 1. Confirm uninstall page
!include "pages\uninstall-confirm.nsh"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.ConfirmShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.ConfirmLeave
!define MUI_PAGE_CUSTOMFUNCTION_PRE un.SkipIfPassive
!insertmacro MUI_UNPAGE_CONFIRM

; 2. Uninstalling Page
!insertmacro MUI_UNPAGE_INSTFILES

Function RustorWelcomePageShow
  SetCtlColors $mui.WelcomePage "111823" "FFFFFF"
  SetCtlColors $mui.WelcomePage.Title "111823" "FFFFFF"
  SetCtlColors $mui.WelcomePage.Text "111823" "FFFFFF"
FunctionEnd

Function RustorFinishPageShow
  SetCtlColors $mui.FinishPage "111823" "FFFFFF"
  SetCtlColors $mui.FinishPage.Title "111823" "FFFFFF"
  SetCtlColors $mui.FinishPage.Text "111823" "FFFFFF"
  SetCtlColors $mui.FinishPage.Run "111823" "FFFFFF"
FunctionEnd

Function RustorLicensePageShow
  SetCtlColors $mui.LicensePage "111823" "FFFFFF"
  SetCtlColors $mui.Licensepage.TopText "111823" "FFFFFF"
  SetCtlColors $mui.Licensepage.Text "111823" "FFFFFF"
  SetCtlColors $mui.Licensepage.LicenseText "111823" "FFFFFF"
FunctionEnd

Function RustorDirectoryPageShow
  SetCtlColors $mui.DirectoryPage "111823" "FFFFFF"
  SetCtlColors $mui.DirectoryPage.Text "111823" "FFFFFF"
  SetCtlColors $mui.DirectoryPage.DirectoryBox "111823" "FFFFFF"
  SetCtlColors $mui.DirectoryPage.Directory "111823" "FFFFFF"
  SetCtlColors $mui.DirectoryPage.BrowseButton "111823" "F3F4F6"
  SetCtlColors $mui.DirectoryPage.SpaceRequired "111823" "FFFFFF"
  SetCtlColors $mui.DirectoryPage.SpaceAvailable "111823" "FFFFFF"
FunctionEnd

Function RustorComponentsPageShow
  SetCtlColors $mui.ComponentsPage "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.Text "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.InstTypesText "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.ComponentsText "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.InstTypes "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.Components "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.DescriptionTitle "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.DescriptionText "111823" "FFFFFF"
  SetCtlColors $mui.ComponentsPage.SpaceRequired "111823" "FFFFFF"
FunctionEnd

Function RustorStartMenuPageShow
  SetCtlColors $mui.StartMenuPage "111823" "FFFFFF"
  SetCtlColors $mui.StartMenuPage.Location "111823" "FFFFFF"
  SetCtlColors $mui.StartMenuPage.FolderList "111823" "FFFFFF"
FunctionEnd

Function PageAdditionalTasks
  ${If} $PassiveMode = 1
  ${OrIf} $NoShortcutMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Additional tasks" "Choose which optional shortcuts to create"
  nsDialogs::Create 1018
  Pop $AdditionalTasksDialog
  ${If} $AdditionalTasksDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 20u "Choose the shortcuts to create for your Rustor installation."
  Pop $0
  SetCtlColors $0 "111823" "FFFFFF"

  ${NSD_CreateCheckbox} 0 36u 100% 12u "Create a Desktop shortcut"
  Pop $DesktopShortcutCheckbox
  ${If} $CreateDesktopShortcut = 1
    SendMessage $DesktopShortcutCheckbox ${BM_SETCHECK} ${BST_CHECKED} 0
  ${EndIf}
  SetCtlColors $DesktopShortcutCheckbox "111823" "FFFFFF"

  ${NSD_CreateCheckbox} 0 58u 100% 12u "Create a Start Menu shortcut"
  Pop $StartMenuShortcutCheckbox
  ${If} $CreateStartMenuShortcut = 1
    SendMessage $StartMenuShortcutCheckbox ${BM_SETCHECK} ${BST_CHECKED} 0
  ${EndIf}
  SetCtlColors $StartMenuShortcutCheckbox "111823" "FFFFFF"

  SetCtlColors $AdditionalTasksDialog "111823" "FFFFFF"
  nsDialogs::Show
FunctionEnd

Function PageLeaveAdditionalTasks
  ${NSD_GetState} $DesktopShortcutCheckbox $CreateDesktopShortcut
  ${NSD_GetState} $StartMenuShortcutCheckbox $CreateStartMenuShortcut
FunctionEnd

Function PageReady
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Ready to install Rustor" "Review your installation choices"
  nsDialogs::Create 1018
  Pop $ReadyDialog
  ${If} $ReadyDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 18u "Installation location"
  Pop $0
  SetCtlColors $0 "111823" "FFFFFF"
  ${NSD_CreateLabel} 0 20u 100% 36u "$INSTDIR"
  Pop $0
  SetCtlColors $0 "111823" "FFFFFF"

  StrCpy $1 "Components:$\r$\nRustor editor (required)$\r$\nMicrosoft Edge WebView2 (installed only if needed)"
  ${If} $CreateDesktopShortcut = 1
    StrCpy $1 "$1$\r$\nDesktop shortcut"
  ${EndIf}
  ${If} $CreateStartMenuShortcut = 1
    StrCpy $1 "$1$\r$\nStart Menu shortcut"
  ${EndIf}
  ${NSD_CreateLabel} 0 66u 100% 90u "$1"
  Pop $0
  SetCtlColors $0 "111823" "FFFFFF"
  SetCtlColors $ReadyDialog "111823" "FFFFFF"
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Install"
  nsDialogs::Show
FunctionEnd

Function RecordInstallDirectoryState
  ${If} $ExistingNsisInstallDetected = 1
  ${AndIf} $PreviousInstallDir != ""
  ${AndIf} $INSTDIR != $PreviousInstallDir
    MessageBox MB_ICONEXCLAMATION "Rustor is already installed at:$\r$\n$PreviousInstallDir$\r$\n$\r$\nSetup will update that installation to protect its settings."
    StrCpy $INSTDIR $PreviousInstallDir
    Abort
  ${EndIf}

  StrCpy $InstallDirectoryHadContents 0
  IfFileExists "$INSTDIR\*.*" 0 install_directory_state_done
  StrCpy $InstallDirectoryHadContents 1
install_directory_state_done:
FunctionEnd

Function RemoveStartMenuShortcut
  !if "${STARTMENUFOLDER}" != ""
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
  !endif
  !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $ShortcutTargetMatches
  ${If} $ShortcutTargetMatches = 1
    !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  ${EndIf}
FunctionEnd

Function RemoveDesktopShortcut
  !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $ShortcutTargetMatches
  ${If} $ShortcutTargetMatches = 1
    !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  ${EndIf}
FunctionEnd

!macro RESTORE_UPGRADE_FILE LABEL RELATIVE_PATH
  IfFileExists "$UpgradeBackupDir\${RELATIVE_PATH}" restore_${LABEL}_old restore_${LABEL}_new
restore_${LABEL}_old:
  Delete "$INSTDIR\${RELATIVE_PATH}"
  CopyFiles /SILENT "$UpgradeBackupDir\${RELATIVE_PATH}" "$INSTDIR\${RELATIVE_PATH}"
  IfErrors restore_upgrade_failed
  Goto restore_${LABEL}_done
restore_${LABEL}_new:
  Delete "$INSTDIR\${RELATIVE_PATH}"
restore_${LABEL}_done:
!macroend

Function RollbackIncompleteInstall
  ${If} $InstallStarted <> 1
  ${OrIf} $InstallCommitted = 1
    Return
  ${EndIf}

  ${If} $RollbackSafe = 2
    DetailPrint "Restoring the previous Rustor installation..."
    ClearErrors
    !insertmacro RESTORE_UPGRADE_FILE "main" "${MAINBINARYNAME}.exe"
    {{#each resources}}
      !insertmacro RESTORE_UPGRADE_FILE "resource{{@index}}" "{{this.[1]}}"
    {{/each}}
    {{#each binaries}}
      !insertmacro RESTORE_UPGRADE_FILE "binary{{@index}}" "{{this}}"
    {{/each}}
    ${If} $PreviousMainBinaryName != ""
    ${AndIf} $PreviousMainBinaryName != "${MAINBINARYNAME}.exe"
      !insertmacro RESTORE_UPGRADE_FILE "legacy" "$PreviousMainBinaryName"
    ${EndIf}
    !insertmacro RESTORE_UPGRADE_FILE "uninstaller" "uninstall.exe"
    ${If} $PreviousDisplayVersion != ""
      WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "$PreviousDisplayVersion"
    ${Else}
      DeleteRegKey SHCTX "${UNINSTKEY}"
    ${EndIf}
    ${If} $PreviousEstimatedSize != ""
      WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$PreviousEstimatedSize"
    ${EndIf}
    ${If} $PreviousMainBinaryName != ""
      WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "$PreviousMainBinaryName"
    ${EndIf}
    Return
restore_upgrade_failed:
    MessageBox MB_ICONSTOP "Rustor could not restore the previous installation completely. Run the setup again to repair it."
    SetErrorLevel 1
    Return
  ${EndIf}

  ${If} $RollbackSafe <> 1
    Return
  ${EndIf}

  DetailPrint "Cleaning up the incomplete Rustor installation..."
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"
  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}
  Delete "$INSTDIR\uninstall.exe"
  {{#each resources_ancestors}}
    RMDir "$INSTDIR\\{{this}}"
  {{/each}}
  Call RemoveStartMenuShortcut
  Call RemoveDesktopShortcut
  DeleteRegKey SHCTX "${UNINSTKEY}"
  DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
FunctionEnd

Function RustorRollbackOnAbort
  Call RollbackIncompleteInstall
FunctionEnd

;Languages
; PageReinstall reads the misspelled `choowHowToInstall` as a fallback, and makensis warns
; about a language string that is read but never set, so default it to an empty string for
; every language. This runs before the language files are included, so a custom language
; file that only defines the old spelling overrides the default and the fallback shows its
; text. `0` as the language id means the language inserted right above.
; TODO: remove the `choowHowToInstall` fallback in a future major version
!define MUI_ABORTWARNING
!define MUI_CUSTOMFUNCTION_ABORT RustorRollbackOnAbort
{{#each languages}}
!insertmacro MUI_LANGUAGE "{{this}}"
LangString choowHowToInstall 0 ""
{{/each}}
!insertmacro MUI_RESERVEFILE_LANGDLL
{{#each language_files}}
  !include "{{this}}"
{{/each}}

Function .onInit
  ${GetParameters} $InstallerArgs
  ${GetOptions} $InstallerArgs "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  !insertmacro SetContext

  ${If} $INSTDIR != "${PLACEHOLDER_INSTALL_DIR}"
    ; Remember the install dir passed with `/D=`,
    ; `MULTIUSER_INIT` overwrites $INSTDIR when install mode is `both`
    StrCpy $CmdLineInstallDir $INSTDIR
  ${Else}
    ; Set default install location
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES32\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif

    Call RestorePreviousInstallLocation
  ${EndIf}


  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  StrCpy $AppStartMenuFolder "${STARTMENUFOLDER}"
  StrCpy $CreateDesktopShortcut 1
  StrCpy $CreateStartMenuShortcut 1
  ${If} $NoShortcutMode = 1
    StrCpy $CreateDesktopShortcut 0
    StrCpy $CreateStartMenuShortcut 0
  ${EndIf}

  ReadRegStr $ExistingUninstallKeyValue SHCTX "${UNINSTKEY}" "UninstallString"
  ${If} $ExistingUninstallKeyValue != ""
    StrCpy $ExistingInstallDetected 1
    StrCpy $ExistingNsisInstallDetected 1
  ${Else}
    Call FindWixInstall
    ${If} $WixSearchResult != ""
      StrCpy $ExistingInstallDetected 1
      ReadRegStr $PreviousInstallDir HKLM "$WixSearchResult" "InstallLocation"
    ${EndIf}
  ${EndIf}
  ${If} $PreviousInstallDir == ""
    Call GetPreviousInstallLocation
  ${EndIf}
  ReadRegStr $PreviousDisplayVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
  ReadRegDWORD $PreviousEstimatedSize SHCTX "${UNINSTKEY}" "EstimatedSize"
  ReadRegStr $PreviousMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  Call RecordInstallDirectoryState

  ; Abort downgrades if they are disabled, in the modes that skip the reinstall page choice:
  ; silent, passive and update
  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    ; Compare with the same installation the reinstall page would: a WiX one first
    Call FindWixInstall
    ${If} $WixSearchResult != ""
      ReadRegStr $ExistingVersion HKLM "$WixSearchResult" "DisplayVersion"
    ${Else}
      ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
    Pop $VersionCompareResult
    ; If downgrading
    ${If} $VersionCompareResult = -1
      ${If} ${Silent}
        !insertmacro WriteErrorToConsole "$(silentDowngrades)"
      ${Else}
        MessageBox MB_ICONSTOP "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif
FunctionEnd

; Sections run in the order they are declared,
; so this has to stay above `Section Install`
!include "${TAURIDIR}\installer\webview2.nsh"

; Size of the installation in KB and the amount of files and directories
; it contains, only the size is used but `${GetSize}` needs all three
Var InstalledSize
Var InstalledFileCount
Var InstalledDirCount

Section "Rustor editor (required)" SEC_INSTALL
  SectionIn RO
  StrCpy $InstallStarted 1

  ; Roll back only into an empty location that had no registered Rustor install.
  ; Never delete existing files if setup is updating an installation in place.
  StrCpy $RollbackSafe 1
  ${If} $InstallDirectoryHadContents = 1
    StrCpy $RollbackSafe 0
  ${EndIf}
  ${If} $ExistingInstallDetected = 1
    StrCpy $RollbackSafe 0
  ${EndIf}

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ${If} $ExistingNsisInstallDetected = 1
  ${AndIf} $PreviousInstallDir == $INSTDIR
    ClearErrors
    StrCpy $UpgradeBackupDir "$PLUGINSDIR\RustorUpgradeBackup"
    CreateDirectory "$UpgradeBackupDir"
    {{#each resources_ancestors}}
      CreateDirectory "$UpgradeBackupDir\\{{this}}"
    {{/each}}
    IfErrors install_failed
    IfFileExists "$INSTDIR\${MAINBINARYNAME}.exe" 0 +3
      CopyFiles /SILENT "$INSTDIR\${MAINBINARYNAME}.exe" "$UpgradeBackupDir\${MAINBINARYNAME}.exe"
      IfErrors install_failed
    {{#each resources}}
      IfFileExists "$INSTDIR\\{{this.[1]}}" 0 +3
        CopyFiles /SILENT "$INSTDIR\\{{this.[1]}}" "$UpgradeBackupDir\\{{this.[1]}}"
        IfErrors install_failed
    {{/each}}
    {{#each binaries}}
      IfFileExists "$INSTDIR\\{{this}}" 0 +3
        CopyFiles /SILENT "$INSTDIR\\{{this}}" "$UpgradeBackupDir\\{{this}}"
        IfErrors install_failed
    {{/each}}
    ${If} $PreviousMainBinaryName != ""
    ${AndIf} $PreviousMainBinaryName != "${MAINBINARYNAME}.exe"
      IfFileExists "$INSTDIR\$PreviousMainBinaryName" 0 +3
        CopyFiles /SILENT "$INSTDIR\$PreviousMainBinaryName" "$UpgradeBackupDir\$PreviousMainBinaryName"
        IfErrors install_failed
    ${EndIf}
    IfFileExists "$INSTDIR\uninstall.exe" 0 +3
      CopyFiles /SILENT "$INSTDIR\uninstall.exe" "$UpgradeBackupDir\uninstall.exe"
      IfErrors install_failed
    StrCpy $RollbackSafe 2
  ${EndIf}

  DetailPrint "Preparing the Rustor installation..."
  ClearErrors
  SetOutPath $INSTDIR
  IfErrors install_failed

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  ; Copy resources
  {{#each resources_dirs}}
    CreateDirectory "$INSTDIR\\{{this}}"
  {{/each}}
  {{#each resources}}
    File /a "/oname={{this.[1]}}" "{{no-escape @key}}"
  {{/each}}
  IfErrors install_failed

  ; Copy external binaries
  {{#each binaries}}
    File /a "/oname={{this}}" "{{no-escape @key}}"
  {{/each}}
  IfErrors install_failed

  ; Copy the executable last so an interrupted in-place upgrade keeps the old
  ; editor binary available until the new resources have been written.
  DetailPrint "Installing the Rustor editor..."
  File "${MAINBINARYSRCPATH}"
  IfErrors install_failed

  ; Create file associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      {{#with (association-description association.description ext) as |description| ~}}
         !insertmacro APP_ASSOCIATE "{{ext}}" "{{or association.name ext}}" "{{description}}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with ${PRODUCTNAME}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      {{/with}}
    {{/each}}
  {{/each}}

  ; Register deep links
  {{#each deep_link_protocols as |protocol| ~}}
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "URL Protocol" ""
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "" "URL:${BUNDLEID} protocol"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  {{/each}}

  ; Create uninstaller
  DetailPrint "Registering Rustor in Windows Installed Apps..."
  WriteUninstaller "$INSTDIR\uninstall.exe"
  IfErrors install_failed

  ; Save $INSTDIR in registry for future installations
  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    ; Save install mode to be selected by default for the next installation such as updating
    ; or when uninstalling
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ; Remove old main binary if it doesn't match new main binary name
  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName != ""
  ${AndIf} $OldMainBinaryName != "${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\$OldMainBinaryName"
  ${EndIf}

  ; Save current MAINBINARYNAME for future updates
  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"

  ; Registry information for add/remove programs
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"

  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $InstalledSize $InstalledFileCount $InstalledDirCount
  IntOp $InstalledSize $InstalledSize + ${ESTIMATEDSIZE}
  IntFmt $InstalledSize "0x%08X" $InstalledSize
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$InstalledSize"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  ; Create or remove shortcuts according to the user's selections.
  !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
    ${If} $NoShortcutMode = 0
    ${AndIf} $UpdateMode <> 1
      ${If} $CreateStartMenuShortcut = 1
        Call CreateOrUpdateStartMenuShortcut
      ${Else}
        Call RemoveStartMenuShortcut
      ${EndIf}
    ${EndIf}
  !insertmacro MUI_STARTMENU_WRITE_END

  ${If} $NoShortcutMode = 0
  ${AndIf} $UpdateMode <> 1
    ${If} $CreateDesktopShortcut = 1
      Call CreateOrUpdateDesktopShortcut
    ${Else}
      Call RemoveDesktopShortcut
    ${EndIf}
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif
  IfErrors install_failed

  ; Auto close this page for passive mode
  ${If} $PassiveMode = 1
    SetAutoClose true
  ${EndIf}
  StrCpy $InstallCommitted 1
  Goto install_done

install_failed:
  Call RollbackIncompleteInstall
  MessageBox MB_ICONSTOP "Rustor could not be installed. Check the available disk space and permissions, then try again."
  SetErrorLevel 1
  Abort "Rustor installation failed."

install_done:
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_INSTALL} "Rustor and its application resources."
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_WEBVIEW2} "Required Microsoft Edge WebView2 runtime. Setup only installs it if it is missing."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; Arguments passed with the `/ARGS` flag,
; forwarded to the app when it is started by the installer
Var LaunchArgs

Function .onInstSuccess
  ; Check for `/R` flag only in silent and passive installers because
  ; GUI installer has a toggle for the user to (re)start the app
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetParameters} $InstallerArgs
    ${GetOptions} $InstallerArgs "/R" $LaunchArgs
    ${IfNot} ${Errors}
      ${GetOptions} $InstallerArgs "/ARGS" $LaunchArgs
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$LaunchArgs"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif

  !insertmacro MUI_UNGETLANGUAGE

  ${un.GetParameters} $InstallerArgs
  ${GetOptions} $InstallerArgs "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  ; Delete app data without user interaction (e.g. in silent or passive mode),
  ; also pre-checks the `Delete app data` check box in interactive mode
  ${GetOptions} $InstallerArgs "/DELETEAPPDATA" $DeleteAppDataCheckboxState
  ${IfNot} ${Errors}
    StrCpy $DeleteAppDataCheckboxState 1
  ${EndIf}
FunctionEnd

{{#if deep_link_protocols}}
; Command a deep link protocol is registered to open,
; used to check whether the protocol belongs to this app
Var DeepLinkCommand
{{/if}}

Section Uninstall

  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Delete the app directory and its content from disk
  ; Copy main executable
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"

  ; Delete resources
  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}

  ; Delete external binaries
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}

  ; Delete app associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      !insertmacro APP_UNASSOCIATE "{{ext}}" "{{or association.name ext}}"
    {{/each}}
  {{/each}}

  ; Delete deep links
  {{#each deep_link_protocols as |protocol| ~}}
    ReadRegStr $DeepLinkCommand SHCTX "Software\Classes\\{{protocol}}\shell\open\command" ""
    ${If} $DeepLinkCommand == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey SHCTX "Software\Classes\\{{protocol}}"
    ${EndIf}
  {{/each}}


  ; Delete uninstaller
  Delete "$INSTDIR\uninstall.exe"

  {{#each resources_ancestors}}
  RMDir /REBOOTOK "$INSTDIR\\{{this}}"
  {{/each}}
  RMDir "$INSTDIR"

  ; Remove shortcuts if not updating
  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId

    ; Remove start menu shortcut
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}

    ; Remove desktop shortcuts
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  ; Remove registry information for add/remove programs
  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ; Removes the Autostart entry for ${PRODUCTNAME} from the HKCU Run key if it exists.
  ; This ensures the program does not launch automatically after uninstallation if it exists.
  ; If it doesn't exist, it does nothing.
  ; We do this when not updating (to preserve the registry value on updates)
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ; Delete app data if the checkbox is selected
  ; and if not updating
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    ; Clear the install location $INSTDIR from registry
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"

    ; Clear the install language from registry
    DeleteRegValue HKCU "${MANUPRODUCTKEY}" "Installer Language"
    DeleteRegKey /ifempty HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"

    SetShellVarContext current
    RmDir /r "$APPDATA\${BUNDLEID}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  ; Auto close if passive mode or updating
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

!if "${INSTALLMODE}" == "both"
Function SetMultiUserInstallLocation
  ; MultiUser defaults to the installer's Program Files folder. Use the app's
  ; architecture when a native x64 installer contains a 32-bit application.
  !if "${ARCH}" == "x86"
    ${If} $MultiUser.InstallMode == "AllUsers"
      StrCpy $INSTDIR "$PROGRAMFILES32\${PRODUCTNAME}"
    ${EndIf}
  !endif

  Call RestorePreviousInstallLocation
FunctionEnd
!endif

Function RestorePreviousInstallLocation
  ; Install dir passed with `/D=` takes precedence
  ${If} $CmdLineInstallDir != ""
    StrCpy $INSTDIR $CmdLineInstallDir
    Return
  ${EndIf}

  Call GetPreviousInstallLocation
  StrCmp $PreviousInstallDir "" +2 0
    StrCpy $INSTDIR $PreviousInstallDir
FunctionEnd

Function GetPreviousInstallLocation
  ; The registered uninstaller path does not depend on the publisher, which may
  ; have changed since the previous installation. Strip its surrounding quotes.
  ReadRegStr $PreviousInstallDir SHCTX "${UNINSTKEY}" "UninstallString"
  StrCpy $PreviousInstallDir $PreviousInstallDir -1 1
  ${GetParent} $PreviousInstallDir $PreviousInstallDir
FunctionEnd

Function Skip
  Abort
FunctionEnd

Function SkipStartMenuPage
  ${If} $PassiveMode = 1
  ${OrIf} $NoShortcutMode = 1
  ${OrIf} $CreateStartMenuShortcut <> 1
    Abort
  ${EndIf}
FunctionEnd

Function SkipIfPassive
  ${IfThen} $PassiveMode = 1  ${|} Abort ${|}
FunctionEnd
Function un.SkipIfPassive
  ${IfThen} $PassiveMode = 1  ${|} Abort ${|}
FunctionEnd
