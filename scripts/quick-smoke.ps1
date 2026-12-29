param(
  [string]$BaseUrl = "http://127.0.0.1:5173"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "=== Super Fast Delivery — Quick Live Smoke Test ($BaseUrl) ===" -ForegroundColor Cyan

function Assert-True($cond, $msg) {
  if (-not $cond) {
    Write-Host "[FAIL] $msg" -ForegroundColor Red
    exit 1
  }
  Write-Host "[PASS] $msg" -ForegroundColor Green
}

# 1. Public bootstrap L1/L2
$boot = Invoke-RestMethod -Uri "$BaseUrl/api/public/bootstrap" -Method Get
Assert-True ($boot.provinces.Count -eq 63) "Public bootstrap returns 63 provinces ($($boot.provinces.Count))"

# 2. Unauthenticated tracking blocked (403)
$got403 = $false
try {
  Invoke-RestMethod -Uri "$BaseUrl/api/public/tracking/SFD-2612-90124" -Method Get | Out-Null
} catch {
  if ($_.Exception.Response.StatusCode.value__ -eq 403) { $got403 = $true }
}
Assert-True $got403 "Unauthenticated tracking returns HTTP 403"

# 3. CAPTCHA + 4-digit phone rejection & verification + redaction
$capBad = Invoke-RestMethod -Uri "$BaseUrl/api/public/captcha" -Method Get
$codeBad = ([regex]::Matches($capBad.imageSvg, '>([23456789A-Z])</text>') | ForEach-Object { $_.Groups[1].Value }) -join ''
$got400 = $false
try {
  Invoke-RestMethod -Uri "$BaseUrl/api/public/tracking/verify" -Method Post -ContentType "application/json" -Body (@{
    waybillCode = "SFD-2612-90124"
    phoneLast4 = "0000"
    captchaId = $capBad.captchaId
    captchaCode = $codeBad
  } | ConvertTo-Json) | Out-Null
} catch {
  if ($_.Exception.Response.StatusCode.value__ -eq 400) { $got400 = $true }
}
Assert-True $got400 "Wrong phoneLast4 rejects with HTTP 400"

$capOk = Invoke-RestMethod -Uri "$BaseUrl/api/public/captcha" -Method Get
$codeOk = ([regex]::Matches($capOk.imageSvg, '>([23456789A-Z])</text>') | ForEach-Object { $_.Groups[1].Value }) -join ''
$ver = Invoke-RestMethod -Uri "$BaseUrl/api/public/tracking/verify" -Method Post -ContentType "application/json" -Body (@{
  waybillCode = "SFD-2612-90124"
  phoneLast4 = "4321"
  captchaId = $capOk.captchaId
  captchaCode = $codeOk
} | ConvertTo-Json)
Assert-True ($ver.verified -eq $true -and $ver.tracking.financialsRedacted -eq $true) "Valid CAPTCHA + 4 digits unlocks masked payload"
Assert-True ($null -eq $ver.tracking.codAmount -and $null -eq $ver.tracking.totalShippingFee) "Public payload hides COD and shipping fee"

# 4. Guest AI redaction
$ai = Invoke-RestMethod -Uri "$BaseUrl/api/ai/chat" -Method Post -ContentType "application/json" -Body (@{
  sessionId = "smoke-ai-check"
  message = "Tra đơn SFD-2612-90124"
} | ConvertTo-Json)
Assert-True (-not ($ai.reply -match "1\.250\.000") -and -not ($ai.reply -match "86\.790")) "Guest AI response masks COD & fee"

Write-Host "All live smoke checks passed!" -ForegroundColor Cyan
