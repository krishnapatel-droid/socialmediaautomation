<#
.SYNOPSIS
    Fully automated GitLab Runner setup for social-media-automation project.

.DESCRIPTION
    Downloads, registers, configures, and starts a GitLab Runner with Docker executor.
    Zero manual input required.

.USAGE
    Run as Administrator:
      powershell -ExecutionPolicy Bypass -File setup-gitlab-runner.ps1

    Flags:
      -DryRun     Preview steps without executing
      -Uninstall  Remove the runner and clean up
#>

param(
    [switch]$DryRun,
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

# ---------------------------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------------------------
$GITLAB_URL          = "https://stagegit.myonsitehealthcare.com"
$GITLAB_API          = "$GITLAB_URL/api/v4"
$GITLAB_TOKEN        = "1B-UGyxqCVSVekrbQash"
$PROJECT_ID          = 84
$RUNNER_DIR          = "C:\GitLab-Runner"
$RUNNER_EXE          = "$RUNNER_DIR\gitlab-runner.exe"
$CONFIG_FILE         = "$RUNNER_DIR\config.toml"
$RUNNER_NAME         = "social-media-automation-runner"
$RUNNER_TAGS         = "docker,node,social-media-automation"
$DEFAULT_IMAGE       = "node:20-alpine"
$DOWNLOAD_URL        = "https://s3.dualstack.us-east-1.amazonaws.com/gitlab-runner-downloads/latest/binaries/gitlab-runner-windows-amd64.exe"

# Bypass self-signed cert issues for self-hosted GitLab
Add-Type @"
using System.Net;
using System.Security.Cryptography.X509Certificates;
public class TrustAll : ICertificatePolicy {
    public bool CheckValidationResult(ServicePoint sp, X509Certificate cert, WebRequest req, int problem) { return true; }
}
"@ -ErrorAction SilentlyContinue
[System.Net.ServicePointManager]::CertificatePolicy = New-Object TrustAll
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# ---------------------------------------------------------------------------
# HELPERS
# ---------------------------------------------------------------------------
function Write-Step($step, $msg) {
    Write-Host "`n  [$step] " -ForegroundColor Cyan -NoNewline
    Write-Host $msg
}

function Write-Ok($msg) {
    Write-Host "  [OK] " -ForegroundColor Green -NoNewline
    Write-Host $msg
}

function Write-Warn($msg) {
    Write-Host "  [WARN] " -ForegroundColor Yellow -NoNewline
    Write-Host $msg
}

function Write-Fail($msg) {
    Write-Host "  [FAIL] " -ForegroundColor Red -NoNewline
    Write-Host $msg
}

function Invoke-GitLabApi($method, $path, $body) {
    $headers = @{ "PRIVATE-TOKEN" = $GITLAB_TOKEN; "Content-Type" = "application/json" }
    $uri = "$GITLAB_API$path"
    $params = @{
        Uri             = $uri
        Method          = $method
        Headers         = $headers
        UseBasicParsing = $true
    }
    if ($body) {
        $params.Body = ($body | ConvertTo-Json -Depth 5)
    }
    return Invoke-RestMethod @params
}

# ---------------------------------------------------------------------------
# UNINSTALL
# ---------------------------------------------------------------------------
if ($Uninstall) {
    Write-Host "`n  ==========================================================="
    Write-Host "   GitLab Runner -- Uninstall"
    Write-Host "  ===========================================================`n"

    if (Test-Path $RUNNER_EXE) {
        Write-Step "1" "Stopping runner service..."
        & $RUNNER_EXE stop 2>$null
        Write-Step "2" "Uninstalling runner service..."
        & $RUNNER_EXE uninstall 2>$null
        Write-Ok "Service removed."
    }

    if (Test-Path $RUNNER_DIR) {
        Write-Step "3" "Removing $RUNNER_DIR..."
        Remove-Item -Recurse -Force $RUNNER_DIR
        Write-Ok "Directory removed."
    }

    Write-Host "`n  Uninstall complete.`n"
    exit 0
}

# ---------------------------------------------------------------------------
# MAIN
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "  ==========================================================="
Write-Host "   GitLab Runner -- Automated Setup"
Write-Host "  ==========================================================="
Write-Host ""

if ($DryRun) {
    Write-Warn "DRY RUN MODE -- no changes will be made"
    Write-Host ""
}

# ---------------------------------------------------------------------------
# STEP 0: Check prerequisites
# ---------------------------------------------------------------------------
Write-Step "STEP 0" "Checking prerequisites..."

# Check Docker
$dockerRunning = $false
try {
    $dockerInfo = docker info 2>&1
    if ($LASTEXITCODE -eq 0) {
        $dockerRunning = $true
        Write-Ok "Docker is running."
    }
} catch {}

if (-not $dockerRunning) {
    Write-Warn "Docker is NOT running. Runner will be registered but jobs will fail until Docker is started."
    Write-Host "         Install Docker Desktop from https://www.docker.com/products/docker-desktop/"
    Write-Host "         Start Docker Desktop before triggering any pipeline."
}

# Check network connectivity to GitLab
try {
    $health = Invoke-RestMethod -Uri "$GITLAB_URL" -UseBasicParsing -TimeoutSec 10 -ErrorAction SilentlyContinue
    Write-Ok "GitLab server reachable at $GITLAB_URL"
} catch {
    try {
        $resp = Invoke-WebRequest -Uri "$GITLAB_URL" -UseBasicParsing -TimeoutSec 10 -ErrorAction SilentlyContinue
        Write-Ok "GitLab server reachable at $GITLAB_URL (HTTP $($resp.StatusCode))"
    } catch {
        Write-Fail "Cannot reach $GITLAB_URL -- ensure VPN is connected."
        exit 1
    }
}

# ---------------------------------------------------------------------------
# STEP 1: Download GitLab Runner
# ---------------------------------------------------------------------------
Write-Step "STEP 1" "Downloading GitLab Runner..."

if (-not (Test-Path $RUNNER_DIR)) {
    if (-not $DryRun) { New-Item -ItemType Directory -Path $RUNNER_DIR -Force | Out-Null }
    Write-Ok "Created $RUNNER_DIR"
}

if (Test-Path $RUNNER_EXE) {
    Write-Ok "Runner binary already exists at $RUNNER_EXE"
} else {
    if ($DryRun) {
        Write-Ok "Would download from $DOWNLOAD_URL"
    } else {
        Write-Host "         Downloading (this may take a minute)..."
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            $wc = New-Object System.Net.WebClient
            $wc.DownloadFile($DOWNLOAD_URL, $RUNNER_EXE)
            Write-Ok "Downloaded to $RUNNER_EXE"
        } catch {
            Write-Fail "Download failed: $($_.Exception.Message)"
            Write-Host "         Manual download: $DOWNLOAD_URL"
            Write-Host "         Save as: $RUNNER_EXE"
            exit 1
        }
    }
}

# ---------------------------------------------------------------------------
# STEP 2: Register runner via GitLab API
# ---------------------------------------------------------------------------
Write-Step "STEP 2" "Registering runner with GitLab API..."

$runnerToken = $null

if ($DryRun) {
    Write-Ok "Would call POST /user/runners for project $PROJECT_ID"
    $runnerToken = "DRY-RUN-TOKEN"
} else {
    try {
        $result = Invoke-GitLabApi -method "POST" -path "/user/runners" -body @{
            runner_type  = "project_type"
            project_id   = $PROJECT_ID
            description  = $RUNNER_NAME
            tag_list     = $RUNNER_TAGS
            run_untagged = $true
            locked       = $true
        }
        $runnerToken = $result.token
        $runnerId = $result.id
        Write-Ok "Runner registered (ID: $runnerId)"
        Write-Ok "Authentication token received: $($runnerToken.Substring(0,6))****"
    } catch {
        $errMsg = $_.Exception.Message

        # If API returns 409/conflict or runner already exists, try to find existing one
        Write-Warn "API registration returned: $errMsg"
        Write-Host "         Checking for existing runners..."

        try {
            $runners = Invoke-GitLabApi -method "GET" -path "/runners?tag_list=$RUNNER_TAGS"
            $existing = $runners | Where-Object { $_.description -eq $RUNNER_NAME } | Select-Object -First 1
            if ($existing) {
                Write-Ok "Found existing runner: $($existing.description) (ID: $($existing.id))"
                Write-Warn "Cannot retrieve token for existing runner. Using register command instead."
            }
        } catch {}

        # Fallback: use gitlab-runner register command
        Write-Step "STEP 2b" "Falling back to gitlab-runner register command..."
        if (-not $DryRun) {
            & $RUNNER_EXE register `
                --non-interactive `
                --url $GITLAB_URL `
                --token $GITLAB_TOKEN `
                --executor "docker" `
                --docker-image $DEFAULT_IMAGE `
                --description $RUNNER_NAME `
                --tag-list $RUNNER_TAGS `
                --run-untagged="true" `
                --locked="true" `
                --docker-tlsverify="false" `
                --docker-pull-policy="if-not-present" `
                --docker-volumes "/cache" 2>&1

            if (Test-Path $CONFIG_FILE) {
                Write-Ok "Runner registered via CLI. Config written to $CONFIG_FILE"
                $runnerToken = "CLI_REGISTERED"
            } else {
                Write-Fail "Registration failed. Check your token and network."
                exit 1
            }
        }
    }
}

# ---------------------------------------------------------------------------
# STEP 3: Write config.toml
# ---------------------------------------------------------------------------
Write-Step "STEP 3" "Writing runner configuration..."

if ($runnerToken -ne "CLI_REGISTERED") {
    $configContent = @"
concurrent = 2
check_interval = 5
shutdown_timeout = 0

[session_server]
  session_timeout = 1800

[[runners]]
  name = "$RUNNER_NAME"
  url = "$GITLAB_URL"
  id = 0
  token = "$runnerToken"
  token_obtained_at = "$(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssZ')"
  executor = "docker"
  [runners.docker]
    image = "$DEFAULT_IMAGE"
    privileged = false
    disable_entrypoint_overwrite = false
    oom_kill_disable = false
    disable_cache = false
    volumes = ["/cache"]
    tls_verify = false
    pull_policy = ["if-not-present"]
    shm_size = 0
    network_mtu = 0
"@

    if ($DryRun) {
        Write-Ok "Would write config.toml:"
        Write-Host ""
        $configContent -split "`n" | ForEach-Object { Write-Host "    $_" }
        Write-Host ""
    } else {
        Set-Content -Path $CONFIG_FILE -Value $configContent -Encoding UTF8
        Write-Ok "Config written to $CONFIG_FILE"
    }
}

# ---------------------------------------------------------------------------
# STEP 4: Install and start as Windows service
# ---------------------------------------------------------------------------
Write-Step "STEP 4" "Installing and starting runner service..."

if ($DryRun) {
    Write-Ok "Would run: gitlab-runner.exe install"
    Write-Ok "Would run: gitlab-runner.exe start"
} else {
    # Stop existing service if running
    try { & $RUNNER_EXE stop 2>$null } catch {}
    try { & $RUNNER_EXE uninstall 2>$null } catch {}

    # Try elevated install -- if not admin, fall back to run mode
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

    if ($isAdmin) {
        Write-Host "         Installing service..."
        $installOutput = & $RUNNER_EXE install 2>&1
        Write-Ok "Service installed."

        Write-Host "         Starting service..."
        $startOutput = & $RUNNER_EXE start 2>&1
        Write-Ok "Service started."

        Start-Sleep -Seconds 3
        $statusOutput = & $RUNNER_EXE status 2>&1
        if ($statusOutput -match "running") {
            Write-Ok "Runner service is RUNNING."
        } else {
            Write-Warn "Service status: $statusOutput"
        }
    } else {
        Write-Warn "Not running as Administrator -- skipping Windows service install."
        Write-Host "         Starting runner in foreground mode instead..."
        Write-Host "         (To install as service, re-run this script as Administrator)"
        Write-Host ""
        Write-Host "         Starting gitlab-runner run in background..."
        $proc = Start-Process -FilePath $RUNNER_EXE -ArgumentList "run", "--working-directory", $RUNNER_DIR, "--config", $CONFIG_FILE -WindowStyle Hidden -PassThru
        Start-Sleep -Seconds 3
        if (-not $proc.HasExited) {
            Write-Ok "Runner is running in background (PID: $($proc.Id))"
        } else {
            Write-Warn "Runner process exited. Check config.toml for errors."
        }
    }
}

# ---------------------------------------------------------------------------
# STEP 5: Verify runner is online in GitLab
# ---------------------------------------------------------------------------
Write-Step "STEP 5" "Verifying runner in GitLab..."

if ($DryRun) {
    Write-Ok "Would verify runner appears online in GitLab project #$PROJECT_ID"
} else {
    Start-Sleep -Seconds 5
    try {
        $projectRunners = Invoke-GitLabApi -method "GET" -path "/projects/$PROJECT_ID/runners"
        $ours = $projectRunners | Where-Object { $_.description -eq $RUNNER_NAME }
        if ($ours) {
            Write-Ok "Runner found in project: $($ours.description) (ID: $($ours.id), Status: $($ours.status))"
        } else {
            Write-Warn "Runner not yet visible in project. It may take a minute to appear."
            Write-Host "         Check: $GITLAB_URL/Krishna/social-media-automation/-/settings/ci_cd (Runners section)"
        }
    } catch {
        Write-Warn "Could not query project runners: $($_.Exception.Message)"
        Write-Host "         Check manually: $GITLAB_URL/Krishna/social-media-automation/-/settings/ci_cd"
    }
}

# ---------------------------------------------------------------------------
# SUMMARY
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "  ==========================================================="
Write-Host "   Setup Complete"
Write-Host "  ==========================================================="
Write-Host ""
Write-Host "  Runner:     $RUNNER_NAME"
Write-Host "  Location:   $RUNNER_DIR"
Write-Host "  Executor:   Docker ($DEFAULT_IMAGE)"
Write-Host "  GitLab:     $GITLAB_URL"
Write-Host "  Project:    #$PROJECT_ID (social-media-automation)"
Write-Host "  Tags:       $RUNNER_TAGS"
Write-Host ""
Write-Host "  Commands:"
Write-Host "    gitlab-runner.exe status    -- Check if running"
Write-Host "    gitlab-runner.exe stop      -- Stop the service"
Write-Host "    gitlab-runner.exe start     -- Start the service"
Write-Host "    gitlab-runner.exe restart   -- Restart after config change"
Write-Host ""
Write-Host "  Uninstall:"
Write-Host "    powershell -File setup-gitlab-runner.ps1 -Uninstall"
Write-Host ""
