$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$icon = Join-Path $PSScriptRoot 'YCNTokens.ico'

# Pack the generated artwork at native Windows DPI sizes. Keep the PNG source intact.
$sizes = @(16, 20, 24, 32, 40, 48, 64, 96, 128, 256)
$frames = @{}
$art = [System.Drawing.Bitmap]::new((Join-Path $PSScriptRoot 'Assets\Ruri.png'))
try {
    if ($art.Width -ne $art.Height) { throw 'Expected square artwork' }
    foreach ($size in $sizes) {
        $bmp = [System.Drawing.Bitmap]::new($size,$size,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $buffer = [IO.MemoryStream]::new()
        $attr = [System.Drawing.Imaging.ImageAttributes]::new()
        try {
            $g.InterpolationMode = 'HighQualityBicubic'
            $g.PixelOffsetMode = 'HighQuality'
            $g.CompositingMode = 'SourceCopy'
            $attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
            $rect = [System.Drawing.Rectangle]::new(0,0,$size,$size)
            $g.DrawImage($art,$rect,0,0,$art.Width,$art.Height,[System.Drawing.GraphicsUnit]::Pixel,$attr)
            $bmp.Save($buffer,[System.Drawing.Imaging.ImageFormat]::Png)
            $frames[$size] = $buffer.ToArray()
        } finally {
            $attr.Dispose(); $buffer.Dispose(); $g.Dispose(); $bmp.Dispose()
        }
    }
} finally { $art.Dispose() }
[IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'Assets\Ruri-128.png'),$frames[128])
$writer = [IO.BinaryWriter]::new([IO.File]::Create($icon))
try {
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$sizes.Count)
    $offset = 6 + 16 * $sizes.Count
    foreach ($size in $sizes) {
        $writer.Write([byte]($size % 256))
        $writer.Write([byte]($size % 256))
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([int]$frames[$size].Length)
        $writer.Write([int]$offset)
        $offset += $frames[$size].Length
    }
    foreach ($size in $sizes) { $writer.Write([byte[]]$frames[$size]) }
} finally { $writer.Dispose() }
$env:DOTNET_CLI_HOME = Join-Path $PSScriptRoot '.local\dotnet'
$env:NUGET_PACKAGES = Join-Path $PSScriptRoot '.local\nuget'
$project = Join-Path $PSScriptRoot 'Desktop\YCNTokens.csproj'
$offline = Join-Path $PSScriptRoot '.local\Microsoft.Web.WebView2.1.0.2903.40.nupkg'
if (Test-Path -LiteralPath $offline) {
    if ((Get-FileHash -LiteralPath $offline).Hash -ne 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74') {
        throw 'Unexpected WebView2 SDK package'
    }
    & dotnet restore $project --source (Split-Path -Parent $offline)
} else {
    & dotnet restore $project
}
if ($LASTEXITCODE -ne 0) { throw 'Failed to restore WebView2 SDK' }
& dotnet publish $project --no-restore -c Release -o (Join-Path $PSScriptRoot 'App') -p:UseSharedCompilation=false
if ($LASTEXITCODE -ne 0) { throw 'Failed to publish Windows app' }

# Build the single-file launcher exe at the project root, embedding YCNTokens.ico.
$launcher = Join-Path $PSScriptRoot 'Launcher\YCNTokens.Launcher.csproj'
& dotnet publish $launcher -c Release -o $PSScriptRoot -p:UseSharedCompilation=false
if ($LASTEXITCODE -ne 0) { throw 'Failed to publish YCNTokens.exe' }

# Keep a copy of the desktop shortcut beside the app for easy restoration.
$exe = Join-Path $PSScriptRoot 'YCNTokens.exe'
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut((Join-Path $PSScriptRoot 'YCNTokens.lnk'))
$link.TargetPath = $exe
$link.WorkingDirectory = $PSScriptRoot
$link.IconLocation = "$exe,0"
$link.Description = 'YCNTokens'
$link.WindowStyle = 1
$link.Save()
