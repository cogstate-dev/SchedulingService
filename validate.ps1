# Local validation entry point for SchedulingService: the .NET solution.
# Usage: validate.ps1 [format|lint|build|test|all]   (no argument = all)
[CmdletBinding()]
param([Parameter(Position = 0)][string]$Command = 'all')

$ErrorActionPreference = 'Stop'
$Sln = Join-Path $PSScriptRoot 'SchedulingService\SchedulingService.slnx'

# Integration tests need external dependencies (database), so unit validation skips them. CI runs them without this filter.
$UnitTestFilter = 'Category!=Integration & Category!=Live'

function Invoke-Dotnet {
    param([string[]]$Arguments)
    Push-Location $PSScriptRoot
    try { & dotnet @Arguments | Out-Host; return $LASTEXITCODE } finally { Pop-Location }
}

$steps = [ordered]@{
    lint  = @('format', $Sln, '--verify-no-changes', '--verbosity', 'quiet')
    build = @('build', $Sln, '-warnaserror', '--no-incremental', '-nologo', '-v', 'q')
    test  = @('test', $Sln, '-nologo', '-v', 'q', '--filter', $UnitTestFilter)
}

switch ($Command.ToLowerInvariant()) {
    'format' { exit (Invoke-Dotnet @('format', $Sln, '--verbosity', 'quiet')) }
    { $_ -in 'lint', 'build', 'test' } {
        $rc = Invoke-Dotnet $steps[$_]
        Write-Host "[validate] $_ $(if ($rc -eq 0) { 'PASSED' } else { "FAILED (exit code $rc)" })"
        exit $rc
    }
    'all' {
        foreach ($name in $steps.Keys) {
            $rc = Invoke-Dotnet $steps[$name]
            if ($rc -ne 0) { Write-Host "[validate] ALL FAILED at step: $name"; exit $rc }
            Write-Host "[validate] $name PASSED"
        }
        Write-Host '[validate] ALL PASSED (lint, build, test)'
        exit 0
    }
    default { Write-Host 'Usage: validate.ps1 [format|lint|build|test|all]'; exit 1 }
}
