# Idempotently calibrates Terror of Demogorgon default base_Time (by adventure_Length)
# and includes quick high-value (>= 0.20) optional objectives by default in JavaScript/JSON_Table.js.
$ErrorActionPreference = 'Stop'

$tablePath = Join-Path (Split-Path $PSScriptRoot -Parent) 'JavaScript\JSON_Table.js'
$raw = [System.IO.File]::ReadAllText($tablePath, [System.Text.Encoding]::UTF8)

$marker = 'let table_Body_Array = ['
$mIdx = $raw.IndexOf($marker)
if ($mIdx -lt 0) { throw 'Could not find table_Body_Array' }
$prefix = $raw.Substring(0, $mIdx + $marker.Length - 1)
$endIdx = $raw.LastIndexOf(']')
$suffix = $raw.Substring($endIdx + 1)
$jsonText = $raw.Substring($mIdx + $marker.Length - 1, $endIdx - ($mIdx + $marker.Length - 1) + 1)

Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 2147483647
$rows = $ser.DeserializeObject($jsonText)

$updatedTime = 0
$updatedOpts = 0

foreach ($row in $rows) {
    if ($row['adventure_Pack'] -ne 'Terror of Demogorgon') { continue }
    $type = [string]$row['adventure_Type']
    $len  = [string]$row['adventure_Length']

    if ($type -eq 'Standard' -or $type -eq 'Raid') {
        $bt = $row['base_Time']
        if ($bt -and $bt.ContainsKey('Default') -and [double]$bt['Default'] -eq 10) {
            if ($type -eq 'Raid') { $bt['Default'] = 20 }
            elseif ($len -eq 'Short') { $bt['Default'] = 5 }
            elseif ($len -eq 'Medium') { $bt['Default'] = 8 }
            elseif ($len -eq 'Long') { $bt['Default'] = 12 }
            elseif ($len -eq 'Very Long') { $bt['Default'] = 16 }
            $updatedTime++
        }
        $opts = $row['optional_Objectives']
        if ($opts) {
            foreach ($o in $opts) {
                if ([double]$o['value'] -ge 0.20 -and -not [bool]$o['included']) {
                    $o['included'] = $true
                    $updatedOpts++
                }
            }
        }
    }
}

# Serialize rows back in the repo's exact pretty-per-row format
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('[')
for ($i = 0; $i -lt $rows.Count; $i++) {
    if ($i -gt 0) { [void]$sb.Append(",`r`n") }
    $r = $rows[$i]
    [void]$sb.Append("{`r`n")
    $keys = @(
        'completed','level','adventure_Tier','available_Adventure_Tiers','adventure_Name','adventure_Link',
        'adventure_Type','adventure_Length','location','location_Link','adventure_Pack','adventure_Pack_Link',
        'patron','chest_Properties','available_Items','saga_Contribution','saga_Link','saga_Experience',
        'base_Experience','experience_Modifiers','optional_Objectives','total_Experience','reaper_Experience',
        'total_Favor','available_Favor','collectables','average_Sentient_Experience','average_Reaper_Fragments',
        'custom_Weight','total_Weight','base_Time','travel_Time','total_Time','total_Weight_Over_Time',
        'damage_Reduction_Information','notes'
    )
    $first = $true
    foreach ($k in $keys) {
        if (-not $r.ContainsKey($k)) { continue }
        if (-not $first) { [void]$sb.Append(",`r`n") }
        $first = $false
        $valJson = $ser.Serialize($r[$k])
        [void]$sb.Append("`t`"$k`": $valJson")
    }
    foreach ($k in $r.Keys) {
        if ($keys -contains $k) { continue }
        if (-not $first) { [void]$sb.Append(",`r`n") }
        $first = $false
        $valJson = $ser.Serialize($r[$k])
        [void]$sb.Append("`t`"$k`": $valJson")
    }
    [void]$sb.Append("`r`n}")
}
[void]$sb.Append(']')

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($tablePath, $prefix + $sb.ToString() + $suffix, $utf8NoBom)
Write-Host "Calibrated Terror of Demogorgon: updatedTime=$updatedTime rows, updatedOpts=$updatedOpts optionals"
