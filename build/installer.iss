; Inno Setup script for the Everline Windows installer.
; Built by scripts/make-installer.ps1, which passes AppVersion and AppStage
; from package.json. The packaged app folder comes from scripts/package.mjs.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef AppStage
  #define AppStage ""
#endif

#define AppName "Everline"
#define AppExe "Everline.exe"

[Setup]
AppId={{8E4B2A6C-3B7E-4F0D-9B1E-6D2C8A5F7E41}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion} {#AppStage}
AppPublisher=Alex Hardiment
AppPublisherURL=https://github.com/AHardiment/everline
AppSupportURL=https://github.com/AHardiment/everline/issues
AppUpdatesURL=https://github.com/AHardiment/everline/releases
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} installer
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\artifacts
OutputBaseFilename=Everline-Setup
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a shortcut on the desktop"; GroupDescription: "Shortcuts:"; Flags: checkedonce

[Files]
Source: "..\release\Everline-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent
