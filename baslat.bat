@echo off
echo ========================================
echo IR Kumanda Web Arayuzu Baslatiliyor...
echo ========================================
echo.
echo Python kontrol ediliyor...

python --version >nul 2>&1
if %errorlevel% == 0 (
    echo Python bulundu!
    echo.
    echo Web sunucusu baslatiliyor...
    echo Tarayicida http://localhost:8000 adresine gidin
    echo.
    echo Sunucuyu durdurmak icin Ctrl+C basin
    echo.
    python -m http.server 8000
) else (
    echo Python bulunamadi!
    echo.
    echo Lutfen asagidaki yontemlerden birini kullanin:
    echo.
    echo 1. VS Code + Live Server eklentisi (ONERILEN)
    echo 2. Python yukleyin: https://www.python.org/downloads/
    echo 3. Node.js yukleyin: https://nodejs.org/
    echo.
    echo Detayli bilgi icin WEB_ARAYUZ_CALISTIRMA.md dosyasina bakin.
    echo.
    pause
)

