# Signs the Windows exe with a code-signing certificate you provide. No certificate or password is stored in the repo.
#   $env:FRSMODS_PFX = "C:\path\to\cert.pfx"; $env:FRSMODS_PFX_PASSWORD = "..."; ./desktop/sign.ps1
# Needs signtool.exe (Windows SDK). Without FRSMODS_PFX it does nothing and says so.
param([string]$Exe = "$PSScriptRoot\target\release\frs-mods.exe")
if (-not $env:FRSMODS_PFX) { Write-Host "FRSMODS_PFX is not set: not signing (see desktop/SIGNING.md)"; exit 0 }
$st = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match "x64" } | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $st) { Write-Host "signtool.exe not found: install the Windows SDK"; exit 1 }
& $st.FullName sign /f $env:FRSMODS_PFX /p $env:FRSMODS_PFX_PASSWORD /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /d "FRS Mods" $Exe
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $st.FullName verify /pa $Exe
