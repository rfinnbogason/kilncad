; Kiln's Windows installer (Inno Setup 7). Built by scripts/build-desktop.mjs with --installer, which passes:
;   /DAppVersion=<version>  /DSourceDir=<the assembled Kiln folder>  /DOutputDir=<where Kiln-Setup-<version>.exe goes>
;
; Installs for the current Windows user only (%LOCALAPPDATA%\Programs\Kiln), so it never asks for administrator
; rights. Updating installs over the old version; designs (WebView2 storage in %LOCALAPPDATA%\Kiln) and the licence
; (%APPDATA%\Kiln) are never touched, by updates or by uninstalling.

#ifndef AppVersion
  #error Pass /DAppVersion=<version>
#endif
#ifndef SourceDir
  #error Pass /DSourceDir=<the assembled Kiln folder>
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif

[Setup]
; Never change AppId: Windows recognises updates and the uninstaller by it.
AppId={{B899EB6F-3B40-4F02-8015-F51A94CF7F0C}
AppName=Kiln
AppVersion={#AppVersion}
AppVerName=Kiln {#AppVersion}
AppPublisher=Kiln
AppPublisherURL=https://kilncad.com
AppSupportURL=https://kilncad.com/support
AppUpdatesURL=https://kilncad.com/download
AppCopyright=Kiln contributors. Free software under the GNU AGPL 3.0.
VersionInfoVersion={#AppVersion}
VersionInfoProductName=Kiln
VersionInfoDescription=Kiln Setup
PrivilegesRequired=lowest
DefaultDirName={autopf}\Kiln
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename=Kiln-Setup-{#AppVersion}
SetupIconFile=..\art\kiln.ico
UninstallDisplayIcon={app}\Kiln.exe
UninstallDisplayName=Kiln
WizardStyle=modern dark hidebevels
WizardImageFile=..\art\wizard-202x386.png,..\art\wizard-269x515.png,..\art\wizard-336x643.png,..\art\wizard-403x772.png,..\art\wizard-430x824.png,..\art\wizard-498x953.png,..\art\wizard-534x1022.png
WizardSmallImageFile=..\art\wizard-small-58.png,..\art\wizard-small-77.png,..\art\wizard-small-97.png,..\art\wizard-small-116.png,..\art\wizard-small-124.png,..\art\wizard-small-143.png,..\art\wizard-small-159.png
WizardImageBackColor=#0b1015
Compression=lzma2/ultra64
SolidCompression=yes
#ifdef SIGN
; Code signing, when build-desktop.mjs has a signing command (KILN_SIGNTOOL): signs the installer and the uninstaller.
SignTool=kiln
SignedUninstaller=yes
#endif
; Close a running Kiln (the window and its engine) before updating its files, and offer to restart it after.
CloseApplications=force
RestartApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
WelcomeLabel1=Welcome to Kiln
WelcomeLabel2=Kiln is 3D design for 3D printing: your AI app builds the part, you finish it by hand.%n%nThis installs Kiln {#AppVersion} for you on this computer. It takes about a minute and doesn't need administrator rights.
FinishedHeadingLabel=Kiln is ready
FinishedLabelNoIcons=Kiln is installed.
FinishedLabel=Kiln is installed. You'll find it in the Start menu.
ClickFinish=Click Finish to close this window.
WizardSelectTasks=Shortcuts
SelectTasksDesc=Where would you like to find Kiln?
SelectTasksLabel2=Kiln is always in the Start menu. You can also put it on your desktop.
WizardInstalling=Installing Kiln
InstallingLabel=Please wait while Kiln is installed. This takes about a minute.
ButtonInstall=&Install
ButtonNext=&Next

[Tasks]
Name: "desktopicon"; Description: "Put a Kiln shortcut on the desktop"

[InstallDelete]
; The previous version's app files, so nothing stale is left beside the new ones.
Type: filesandordirs; Name: "{app}\app"
Type: files; Name: "{app}\Start Kiln.cmd"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "Start Kiln.cmd"

[Icons]
Name: "{autoprograms}\Kiln"; Filename: "{app}\Kiln.exe"; AppUserModelID: "Kiln.App"; Comment: "3D design for 3D printing"
Name: "{autodesktop}\Kiln"; Filename: "{app}\Kiln.exe"; AppUserModelID: "Kiln.App"; Comment: "3D design for 3D printing"; Tasks: desktopicon

[Run]
Filename: "{app}\Kiln.exe"; Description: "Open Kiln now"; Flags: nowait postinstall skipifsilent
; An update Kiln started itself (silent, with /RELAUNCH=1): open Kiln again when it's done. Other silent installs
; (an IT department deploying Kiln) don't open it.
Filename: "{app}\Kiln.exe"; Flags: nowait; Check: RelaunchAfterUpdate

[UninstallRun]
; Stop a running Kiln before its files are removed.
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM Kiln.exe"; Flags: runhidden; RunOnceId: "StopKiln"

[UninstallDelete]
; Files the running app writes into its own folder (Next.js's page cache). Designs and the licence live elsewhere.
Type: filesandordirs; Name: "{app}\app"

[Code]
function RelaunchAfterUpdate: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:relaunch|0}') = '1');
end;
