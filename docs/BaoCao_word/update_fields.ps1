# Cập nhật mục lục, danh mục hình/bảng và trường SEQ bằng Word, rồi xuất PDF.
# Dùng:  powershell -ExecutionPolicy Bypass -File update_fields.ps1 [đường_dẫn_docx]
param([string]$Path = "$PSScriptRoot\Bao-cao-DACN2-VivuGo-3chuong.docx")
$Path = (Resolve-Path $Path).Path
$pdf = [System.IO.Path]::ChangeExtension($Path, ".pdf")
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($Path, $false, $false)
    $doc.Fields.Update() | Out-Null
    foreach ($t in $doc.TablesOfContents) { $t.Update() | Out-Null }
    foreach ($t in $doc.TablesOfFigures) { $t.Update() | Out-Null }
    $doc.Fields.Update() | Out-Null
    foreach ($t in $doc.TablesOfContents) { $t.UpdatePageNumbers() | Out-Null }
    foreach ($t in $doc.TablesOfFigures) { $t.UpdatePageNumbers() | Out-Null }
    $doc.Save()
    $doc.ExportAsFixedFormat($pdf, 17)
    "pages: " + $doc.ComputeStatistics(2)
    $doc.Close($false)
} finally {
    if ($word.Documents.Count -eq 0) { $word.Quit() }
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
"pdf: $pdf"
