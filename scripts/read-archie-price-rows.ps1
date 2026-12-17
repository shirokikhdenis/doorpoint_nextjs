param(
  [Parameter(Mandatory = $true)]
  [string]$Path
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path -LiteralPath $Path)) {
  Write-Error "File not found: $Path"
  exit 1
}

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
try {
  $wb = $excel.Workbooks.Open((Resolve-Path -LiteralPath $Path).Path)
  $ws = $wb.Sheets.Item(1)
  $lastRow = $ws.UsedRange.Rows.Count
  $rows = New-Object System.Collections.Generic.List[object]

  for ($r = 9; $r -le $lastRow; $r++) {
    $supplierCode = [string]$ws.Cells.Item($r, 1).Text
    $article = [string]$ws.Cells.Item($r, 4).Text
    $description = [string]$ws.Cells.Item($r, 5).Text
    $priceRaw = [string]$ws.Cells.Item($r, 11).Text
    $imageUrl = ""
    $cell = $ws.Cells.Item($r, 12)
  try {
      if ($cell.Hyperlinks.Count -gt 0) {
        $imageUrl = [string]$cell.Hyperlinks.Item(1).Address
      }
    } catch {
      $imageUrl = ""
    }

    $rows.Add([ordered]@{
        supplierCode = $supplierCode.Trim()
        article      = $article.Trim()
        description  = $description.Trim()
        priceRaw     = $priceRaw
        imageUrl     = $imageUrl.Trim()
      })
  }

  $output = @{ rows = $rows }
  $json = $output | ConvertTo-Json -Depth 6 -Compress
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output $json
}
finally {
  if ($wb) { $wb.Close($false) | Out-Null }
  $excel.Quit() | Out-Null
  [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
}