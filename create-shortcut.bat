@echo off
set DIR=%~dp0
set DESK=%USERPROFILE%\Desktop\भगवानकृपा डेअरी.lnk
powershell -Command "$ws=New-Object -ComObject WScript.Shell;$s=$ws.CreateShortcut('%DESK%');$s.TargetPath='%DIR%start.bat';$s.WorkingDirectory='%DIR%';$s.IconLocation='%DIR%public\icon.ico';$s.Description='भगवानकृपा डेअरी';$s.Save()"
echo Desktop shortcut created!
pause
