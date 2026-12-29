# 只读日志，不会影响 Codex。按 Ctrl+C 退出。
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$dir = Join-Path $PSScriptRoot '.tmp'; $cur = ''; $seen = 0
Write-Host 'Codex 宣传片任务 · 实时进度（只看，不影响它；Ctrl+C 退出）' -ForegroundColor Yellow
while ($true) {
  $f = Get-ChildItem $dir -Filter 'codex-*.jsonl' | Sort-Object { [int]($_.BaseName -replace '\D','') } | Select-Object -Last 1
  if ($f.FullName -ne $cur) { $cur = $f.FullName; $seen = 0; Write-Host "`n== $($f.Name) ==" -ForegroundColor Cyan }
  $s = [IO.File]::Open($cur, 'Open', 'Read', 'ReadWrite'); $r = New-Object IO.StreamReader($s, [Text.Encoding]::UTF8)
  $lines = $r.ReadToEnd() -split "`n"; $r.Close()
  for ($i = $seen; $i -lt $lines.Count - 1; $i++) {
    try { $o = $lines[$i] | ConvertFrom-Json } catch { continue }
    if ($o.type -eq 'item.completed' -and $o.item.type -eq 'agent_message') { Write-Host "`n$($o.item.text)" }
    elseif ($o.type -eq 'turn.completed') { Write-Host "`n[这一轮做完了]" -ForegroundColor Green }
    elseif ($o.type -eq 'turn.failed') { Write-Host "`n[停下了：$($o.error.message)]" -ForegroundColor Red }
  }
  $seen = [Math]::Max($seen, $lines.Count - 1)
  if ($args -contains '-once') { break }
  Start-Sleep 3
}
