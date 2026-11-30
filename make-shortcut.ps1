$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut("C:\Users\TUF GAMING\OneDrive\Desktop\BhagwanKrupa Dairy.lnk")
$s.TargetPath = "C:\Users\TUF GAMING\OneDrive\Desktop\BhagwanKrupa\start.bat"
$s.WorkingDirectory = "C:\Users\TUF GAMING\OneDrive\Desktop\BhagwanKrupa"
$s.IconLocation = "C:\Users\TUF GAMING\OneDrive\Desktop\BhagwanKrupa\public\icon.ico"
$s.Save()
Write-Host "Shortcut created successfully!"
