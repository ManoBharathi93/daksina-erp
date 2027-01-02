param([Parameter(Position = 0)][string]$Username = 'admin')

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($Username) -or $Username.Length -gt 100) { throw 'Supply the username to recover.' }
$inspection = docker inspect daksina-app 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Daksina must be installed in Docker on this server PC.' }
$app = @($inspection | ConvertFrom-Json)[0]
$envFile = $app.Config.Labels.'com.docker.compose.project.environment_file'
$project = $app.Config.Labels.'com.docker.compose.project'
$configFiles = $app.Config.Labels.'com.docker.compose.project.config_files'
if (-not $project -or -not $configFiles) { throw 'Could not identify the running Daksina Compose configuration.' }
$composeArgs = @('compose', '--project-name', $project)
if ($envFile) {
    if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) { throw 'The original environment file was not found.' }
    $composeArgs += @('--env-file', $envFile)
}
foreach ($configFile in $configFiles.Split(',')) {
    if (-not (Test-Path -LiteralPath $configFile -PathType Leaf)) { throw 'The original Compose file was not found.' }
    $composeArgs += @('-f', $configFile)
}
$composeArgs += @('run', '--rm', '--no-deps', 'migrate', 'npm', 'run', 'user:recovery-code', '--', $Username)
Write-Host 'Issuing a private, single-use code. The password changes only when the code is redeemed.'
& docker @composeArgs
if ($LASTEXITCODE -ne 0) { throw 'Issuance failed. Check database access and apply the current recovery update and migrations first.' }
