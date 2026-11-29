@echo off
rem Gera o Alterna.ai.exe, instala em %LOCALAPPDATA%\Programs\Alterna.ai e cria o atalho no Menu Iniciar.
rem Rode de novo para atualizar (os dados ficam em %APPDATA%\Alterna.ai e nao sao apagados).
cd /d "%~dp0"
tasklist /fi "imagename eq Alterna.ai.exe" | find /i "Alterna.ai.exe" >nul && (echo Feche o Alterna.ai antes de instalar. & pause & exit /b 1)
echo Conferindo dependencias e o modelo...
call npm install --no-audit --no-fund || (echo Falhou o npm install. & pause & exit /b 1)
echo Gerando o Alterna.ai.exe...
call npx @electron/packager . Alterna.ai --platform=win32 --arch=x64 --icon=build/icon.ico --out=dist --overwrite --app-version=1.1.0 --win32metadata.ProductName=Alterna.ai --win32metadata.FileDescription=Alterna.ai --win32metadata.CompanyName=Alterna.ai --ignore="^/dist" --ignore="^/docs" --ignore="^/design" --ignore="^/node_modules/onnxruntime-web" --ignore="onnxruntime-node/bin/napi-v[0-9]+/(linux|darwin)" --ignore="onnxruntime-node/bin/napi-v[0-9]+/win32/arm64" --no-asar || (echo Falhou ao gerar. & pause & exit /b 1)
robocopy "dist\Alterna.ai-win32-x64" "%LOCALAPPDATA%\Programs\Alterna.ai" /MIR /NFL /NDL /NJH /NJS /NP >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$exe = Join-Path $env:LOCALAPPDATA 'Programs\Alterna.ai\Alterna.ai.exe'; $s = New-Object -ComObject WScript.Shell;" ^
  "$l = $s.CreateShortcut((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Alterna.ai.lnk')); $l.TargetPath = $exe;" ^
  "$l.WorkingDirectory = (Split-Path $exe); $l.IconLocation = \"$exe,0\"; $l.Description = 'Alterna.ai'; $l.Save()"
echo Pronto! O Alterna.ai esta no Menu Iniciar.
timeout /t 3 >nul
