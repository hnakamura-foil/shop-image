# Run this in an elevated PowerShell if other computers cannot reach the site.
# Right-click PowerShell -> Run as administrator, then:
#   Set-ExecutionPolicy -Scope Process Bypass
#   D:\Infinite\scripts\open-firewall.ps1

$ErrorActionPreference = "Stop"

$ruleName = "Ted Boss Image Studio"
$port = 3000

Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule

New-NetFirewallRule `
  -DisplayName $ruleName `
  -Description "Allow inbound HTTP for Ted Boss (Next.js) so other computers can use http://65.109.30.73:3000" `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort $port `
  -Action Allow `
  -Profile Any `
  -Enabled True | Out-Null

Write-Host "Windows Firewall now allows TCP $port from any address."
Write-Host "Open the studio at http://65.109.30.73:$port"
