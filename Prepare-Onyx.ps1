param([Parameter(Mandatory)][ValidatePattern('^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$')][string]$Address)
$ErrorActionPreference = 'Stop'
$stage = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('shaft-race-' + [guid]::NewGuid()))
foreach ($package in 'raceengine','raceresults') {
    $target = New-Item -ItemType Directory -Path (Join-Path $stage.FullName $package)
    foreach ($name in 'gnomod.toml', "$package.gno") {
        $source = Join-Path (Join-Path $PSScriptRoot $package) $name
        $code = [IO.File]::ReadAllText($source).Replace('/shaft_race/', "/$Address/")
        [IO.File]::WriteAllText((Join-Path $target.FullName $name), $code)
    }
}
Write-Output $stage.FullName
