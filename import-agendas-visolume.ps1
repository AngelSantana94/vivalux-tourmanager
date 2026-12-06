# Importa las pestañas oficiales de Visolume a la BD.
#
# Uso (la anon key se pasa en la llamada, no se guarda en el archivo):
#   .\import-agendas-visolume.ps1 -AnonKey "<anon key>" -DryRun
#   .\import-agendas-visolume.ps1 -AnonKey "<anon key>"
#   .\import-agendas-visolume.ps1 -AnonKey "<anon key>" -Secret "<secreto>" -Tabs "Octubre 2026","Noviembre 2026"
# (-Secret solo si definiste VISOLUME_SYNC_SECRET en la edge)
param(
    [string]$AnonKey = $env:SUPABASE_ANON_KEY,
    [string]$Secret  = $env:VISOLUME_SYNC_SECRET,
    [switch]$DryRun,
    [string[]]$Tabs = @("Noviembre 2026")
)

$spreadsheetId = "1dZrkTJ0dKZ0ROy94jx_W7Ie8xiuCWAhtm-bwYwH-NGw"
$url = "https://jaxkgotbstcvbqhpbnnl.supabase.co/functions/v1/sync-google-sheets-visolume"

if (-not $AnonKey) {
    throw "Falta la anon key: usa -AnonKey ""<anon key>""."
}

$headers = @{
    "Authorization" = "Bearer $AnonKey"
    "Content-Type"  = "application/json"
}
if ($Secret) { $headers["x-sync-secret"] = $Secret }

$grandTotal = 0

foreach ($tab in $Tabs) {
    Write-Host "`n=== '$tab' ===" -ForegroundColor Cyan

    $body = @{
        action        = "import_tours"
        spreadsheetId = $spreadsheetId
        range         = "'$tab'"
        dryRun        = [bool]$DryRun
    } | ConvertTo-Json

    try {
        $r = Invoke-RestMethod -Uri $url -Method Post -Headers $headers -Body $body

        if ($DryRun) {
            Write-Host "Se importarían: $($r.wouldImport) tours. IDs por escribir en el Sheet (TM-/C60-): $($r.wouldWriteBackIds)" -ForegroundColor Yellow
            Write-Host "Sin cambios respecto a la BD: $($r.unchangedSkipped.Count)  |  Filas Club de los 60: $($r.club60Rows)"
            $grandTotal += $r.wouldImport
            Write-Host "`n--- DETALLE de cambios (por fecha) ---" -ForegroundColor Cyan
            $r.changes | Sort-Object date, row | ForEach-Object {
                Write-Host "$($_.date)  fila $($_.row)  $($_.serviceId)" -ForegroundColor White
                $_.changes | ForEach-Object { Write-Host "     $_" }
            }
        } else {
            $color = if ($r.success) { "Green" } else { "Red" }
            Write-Host "Importados: $($r.importedCount) de $($r.totalParsed)" -ForegroundColor $color
            Write-Host "IDs escritos en el Sheet: $($r.writeBack.written) de $($r.writeBack.attempted)"
            if ($r.writeBack.error) { Write-Host "  No se pudo escribir en el Sheet: $($r.writeBack.error)" -ForegroundColor Red }
            $grandTotal += $r.importedCount
        }

        if ($r.missingColumns.Count -gt 0) {
            Write-Host "AVISO - no encontré estas columnas (¿renombradas?): $($r.missingColumns -join ', ')" -ForegroundColor Yellow
        }
        if ($DryRun -and $r.ignoredHeaders.Count -gt 0) {
            Write-Host "Columnas que existen pero no se importan: $($r.ignoredHeaders -join ', ')" -ForegroundColor DarkGray
        }
        if ($r.duplicates.Count -gt 0) {
            Write-Host "IDs repetidos (se distinguen por turno o fecha):" -ForegroundColor Yellow
            $r.duplicates | ForEach-Object { Write-Host "  fila $($_.row): $($_.original) -> $($_.assigned)" }
        }
        if ($r.skipped.Count -gt 0) {
            Write-Host "Filas OMITIDAS (revísalas en la hoja):" -ForegroundColor Yellow
            $r.skipped | ForEach-Object { Write-Host "  fila $($_.row): $($_.reason)" }
        }
        if ($r.unmatched.Count -gt 0) {
            Write-Host "Nombres de guía NO reconocidos (se conserva el guía de la BD):" -ForegroundColor Yellow
            $r.unmatched | ForEach-Object { Write-Host "  $_" }
        }
        if ($r.keptGuides.Count -gt 0) {
            Write-Host "Guías CONSERVADOS de la BD (nombre del Sheet no reconocido):" -ForegroundColor Magenta
            $r.keptGuides | ForEach-Object { Write-Host "  $_" }
        }
        if ($r.errors.Count -gt 0) {
            Write-Host "ERRORES de la base de datos:" -ForegroundColor Red
            $r.errors | ForEach-Object { Write-Host "  $_" }
        }
    } catch {
        Write-Host "Error en '$tab' :" -ForegroundColor Red
        if ($_.Exception.Response) {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            Write-Host $reader.ReadToEnd()
        } else {
            Write-Host $_.Exception.Message
        }
    }
}

Write-Host "`nTOTAL: $grandTotal tours" -ForegroundColor Cyan