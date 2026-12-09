param(
    [string]$VersionName = "",
    [int]$VersionCode = 0,
    [switch]$SkipBump
)

$ErrorActionPreference = "Stop"
$rootDir = Split-Path -Parent $PSScriptRoot
Set-Location $rootDir

$gradlePath = Join-Path $rootDir "android\app\build.gradle"
$appUpdateSvcPath = Join-Path $rootDir "src\services\appUpdateService.ts"
$pkgJsonPath = Join-Path $rootDir "package.json"

$gradleContent = Get-Content $gradlePath -Raw
$currentCodeMatch = [regex]::Match($gradleContent, 'versionCode\s+(\d+)')
$currentNameMatch = [regex]::Match($gradleContent, 'versionName\s+"([^"]+)"')
$currentCode = if ($currentCodeMatch.Success) { [int]$currentCodeMatch.Groups[1].Value } else { 109 }
$currentName = if ($currentNameMatch.Success) { $currentNameMatch.Groups[1].Value } else { "1.2.1" }

if ($SkipBump) {
    $nextCode = if ($VersionCode -gt 0) { $VersionCode } else { $currentCode }
    $nextName = if ($VersionName) { $VersionName } else { $currentName }
} else {
    $nextCode = if ($VersionCode -gt 0) { $VersionCode } else { $currentCode + 1 }
    if ($VersionName) {
        $nextName = $VersionName
    } else {
        $parts = $currentName.Split('.')
        if ($parts.Length -eq 3 -and [int]::TryParse($parts[2], [ref]$null)) {
            $parts[2] = ([int]$parts[2] + 1).ToString()
            $nextName = ($parts -join '.')
        } else {
            $nextName = $currentName
        }
    }
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host " Building A1 MOBILES Release APK" -ForegroundColor Cyan
Write-Host " Version: $nextName (Build $nextCode)" -ForegroundColor Yellow
Write-Host "==========================================" -ForegroundColor Cyan

if ($nextCode -ne $currentCode -or $nextName -ne $currentName) {
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $gradleContent = [regex]::Replace($gradleContent, 'versionCode\s+\d+', "versionCode $nextCode")
    $gradleContent = [regex]::Replace($gradleContent, 'versionName\s+"[^"]+"', "versionName `"$nextName`"")
    [System.IO.File]::WriteAllText($gradlePath, $gradleContent, $utf8NoBom)

    if (Test-Path $appUpdateSvcPath) {
        $svcContent = Get-Content $appUpdateSvcPath -Raw
        $svcContent = [regex]::Replace($svcContent, 'versionCode:\s*\d+,', "versionCode: $nextCode,")
        $svcContent = [regex]::Replace($svcContent, "versionName:\s*'[^']+',", "versionName: '$nextName',")
        [System.IO.File]::WriteAllText($appUpdateSvcPath, $svcContent, $utf8NoBom)
    }

    if (Test-Path $pkgJsonPath) {
        $pkgContent = Get-Content $pkgJsonPath -Raw
        $pkgContent = [regex]::Replace($pkgContent, '"version":\s*"[^"]+"', "`"version`": `"$nextName`"")
        [System.IO.File]::WriteAllText($pkgJsonPath, $pkgContent, $utf8NoBom)
    }
}

Write-Host "[1/4] Running TypeScript check..." -ForegroundColor Green
& npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw "TypeScript lint failed." }

Write-Host "[2/4] Building production web bundle..." -ForegroundColor Green
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed." }

Write-Host "[3/4] Syncing Capacitor Android..." -ForegroundColor Green
& npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed." }

Write-Host "[4/4] Building signed Release APK with Gradle..." -ForegroundColor Green
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'C:\Users\admin\AppData\Local\Android\Sdk'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

$gradleBat = 'C:\Users\admin\.gradle\wrapper\dists\gradle-9.3.0-bin\79n14ral3mx1ozqr3csh2u872\gradle-9.3.0\bin\gradle.bat'
Push-Location (Join-Path $rootDir "android")
try {
    if (Test-Path $gradleBat) {
        & $gradleBat assembleRelease --no-daemon
    } else {
        & .\gradlew.bat assembleRelease --no-daemon
    }
    if ($LASTEXITCODE -ne 0) { throw "Gradle assembleRelease failed." }
} finally {
    Pop-Location
}

$apkSrc = Join-Path $rootDir "android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apkSrc)) { throw "Signed APK not found at $apkSrc" }

$releasesDir = Join-Path $rootDir "android\releases"
New-Item -ItemType Directory -Force -Path $releasesDir | Out-Null
$apkDest = Join-Path $releasesDir "A1-MOBILES-v$nextName-build$nextCode.apk"
Copy-Item $apkSrc $apkDest -Force

$sha256 = (Get-FileHash $apkDest -Algorithm SHA256).Hash.ToLowerInvariant()
$sizeMb = [math]::Round((Get-Item $apkDest).Length / 1MB, 2)

Write-Host ""
Write-Host "BUILD COMPLETE!" -ForegroundColor Green
Write-Host "Signed APK   : $apkDest ($sizeMb MB)"
Write-Host "latestVersion: $nextName"
Write-Host "latestCode   : $nextCode"
Write-Host "SHA-256      : $sha256"
Write-Host ""
Write-Host "Firestore (app_config/version) fields for In-App Auto Update:" -ForegroundColor Yellow
Write-Host "  latestVersion     = $nextName"
Write-Host "  latestVersionCode = $nextCode"
Write-Host "  apkDownloadUrl    = <paste HTTPS APK download link>"
Write-Host "  checksumSha256    = $sha256"
