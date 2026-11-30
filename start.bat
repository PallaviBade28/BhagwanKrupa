@echo off
title भगवानकृपा डेअरी
color 0A
cls
echo.
echo  ==========================================
echo   भगवानकृपा दूध संकलन व पशुखाद्य केंद्र
echo  ==========================================
echo.
echo  App सुरू होत आहे... 15-20 seconds थांबा...
echo.
if not exist "node_modules" (
  echo First time setup होत आहे... 5 minutes थांबा...
  call npm install
  call npx electron-rebuild -f -w better-sqlite3
  echo Setup complete!
)
start /B cmd /c "npx next dev -p 3000 > nul 2>&1"
timeout /t 12 /nobreak >nul
npx electron .
FOR /F "tokens=5" %%P IN ('netstat -ano ^| findstr :3000') DO (
  taskkill /F /PID %%P >nul 2>&1
)
exit
