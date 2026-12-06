[CmdletBinding()]
param(
    [switch]$BuildWheel,
    [string]$Python
)

$ErrorActionPreference = 'Stop'
# Return the native exit code even if the caller enables this PowerShell 7 option.
$PSNativeCommandUseErrorActionPreference = $false
$driver = Join-Path $PSScriptRoot 'verify_project.py'
if (-not $PSBoundParameters.ContainsKey('Python')) {
    if ([Environment]::OSVersion.Platform -eq 'Win32NT') {
        if (-not $env:LOCALAPPDATA) {
            [Console]::Error.WriteLine('LOCALAPPDATA is not set. Specify the QA interpreter with -Python <path>.')
            exit 1
        }
        $Python = Join-Path $env:LOCALAPPDATA 'CodexEnvironments\HackRetraction\qa\Scripts\python.exe'
        if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) {
            [Console]::Error.WriteLine("QA interpreter missing: $Python. Recreate the environment with Python 3.12.7 and requirements-qa.txt, or pass -Python <path>.")
            exit 1
        }
    } else {
        $Python = 'python'
    }
}
$arguments = @($driver, '--current-python')
if ($BuildWheel) { $arguments += '--build-wheel' }
try {
    & $Python @arguments
} catch {
    [Console]::Error.WriteLine("Cannot start Python '$Python': $($_.Exception.Message)")
    exit 1
}
exit $LASTEXITCODE
