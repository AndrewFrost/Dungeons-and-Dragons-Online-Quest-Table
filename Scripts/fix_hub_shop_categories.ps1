$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Web.Extensions
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864

function Reclassify-HubPoisInJs([string]$filePath) {
    $txt = [IO.File]::ReadAllText($filePath, [Text.Encoding]::UTF8)
    $changes = New-Object System.Collections.ArrayList
    $newTxt = [regex]::Replace($txt, '(DDO_HUB_MAP_DATA\["([^"]+)"\]\s*=\s*)(\{[^\r\n]+\})(;)', {
        param($m)
        $hub = $m.Groups[2].Value
        $obj = $ser.DeserializeObject($m.Groups[3].Value)
        $pois = $obj["pois"]
        $modified = $false
        if ($pois) {
            foreach ($p in $pois) {
                $nm = [string]$p["name"]
                $oldCat = [string]$p["category"]
                if ($oldCat -ne "Shops") { continue }
                $newCat = $null; $newDet = $null
                if ($nm -match '(?i)Hardcore Vendor') {
                    $newCat = "Event / Rewards"; $newDet = "Hardcore League seasonal reward & challenge turn-in NPC (Mortality — does not buy or sell items)."
                } elseif ($nm -match '(?i)Bundle Item Vendor') {
                    $newCat = "Event / Rewards"; $newDet = "Expansion Collector's / Ultimate Bundle item claim NPC (does not buy or sell items)."
                } elseif ($nm -match '(?i)Festival Organizer|Ice Skate|Ned Chilblain') {
                    $newCat = "Event / Rewards"; $newDet = "Seasonal Festival / Ice Games NPC (does not buy or sell regular items)."
                } elseif ($nm -match '(?i)Clarence Makegood|Griswold Tull|Terrale Alamir|Dinwyn Nutting') {
                    $newCat = "Collector"; $newDet = "House Cannith Challenge Barter Vendor — trades challenge ingredients (does not buy or sell platinum items)."
                } elseif ($nm -match '(?i)Annabelle d''Jorasco|Fingalar d''Phiarlan') {
                    $newCat = "Patron"; $newDet = "House Favor Buff NPC — grants temporary House buffs via dialogue (does not buy or sell items)."
                } elseif ($nm -match '(?i)Hireling') {
                    $newCat = "Hirelings"; $newDet = "Hireling Vendor — purchase hireling contracts."
                } elseif ($nm -match '(?i)Barkeep') {
                    $newCat = "Tavern"; $newDet = "Tavern Barkeep — sells tavern food/drink & buys junk loot."
                }
                if ($newCat) {
                    $p["category"] = $newCat
                    $p["detail"] = $newDet
                    $modified = $true
                    [void]$changes.Add(("{0,-24} | {1,-38} | {2} -> {3}" -f $hub, $nm, $oldCat, $newCat))
                }
            }
        }
        if ($modified) {
            return $m.Groups[1].Value + $ser.Serialize($obj) + $m.Groups[4].Value
        }
        return $m.Value
    })
    [IO.File]::WriteAllText($filePath, $newTxt, (New-Object System.Text.UTF8Encoding($false)))
    return $changes
}

$c1 = Reclassify-HubPoisInJs (Join-Path $root "JavaScript\hub_Maps_3D_Data.js")
$c2 = Reclassify-HubPoisInJs (Join-Path $root "JavaScript\tier2_Hub_Wild_Data.js")
Write-Output ("Reclassified $($c1.Count) POIs in hub_Maps_3D_Data.js and $($c2.Count) POIs in tier2_Hub_Wild_Data.js:")
foreach ($l in ($c1 + $c2)) { Write-Output ("  " + $l) }
