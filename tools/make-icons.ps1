param([string]$Res = (Join-Path $PSScriptRoot "..\android\app\src\main\res"))
# Zeichnet das FretForge-Logo (SVG-Koordinaten 0..64) als Legacy-Launcher-Icons (Android < 8).
Add-Type -AssemblyName System.Drawing
function C([string]$hex,[int]$a=255){ $h=$hex.TrimStart('#'); [System.Drawing.Color]::FromArgb($a,[Convert]::ToInt32($h.Substring(0,2),16),[Convert]::ToInt32($h.Substring(2,2),16),[Convert]::ToInt32($h.Substring(4,2),16)) }
function RoundRect([float]$x,[float]$y,[float]$w,[float]$h,[float]$r){
  $p=New-Object System.Drawing.Drawing2D.GraphicsPath; $d=2*$r
  $p.AddArc($x,$y,$d,$d,180,90); $p.AddArc($x+$w-$d,$y,$d,$d,270,90)
  $p.AddArc($x+$w-$d,$y+$h-$d,$d,$d,0,90); $p.AddArc($x,$y+$h-$d,$d,$d,90,90); $p.CloseFigure(); $p }

function Draw-Icon([int]$size,[bool]$round,[string]$file){
  $bmp=New-Object System.Drawing.Bitmap $size,$size,([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g=[System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode='AntiAlias'; $g.PixelOffsetMode='HighQuality'; $g.Clear([System.Drawing.Color]::Transparent)
  # Hintergrund: dunkles Walnuss wie die App
  $bg=New-Object System.Drawing.SolidBrush (C '#17120f')
  $m=$size*0.04
  if($round){ $g.FillEllipse($bg,$m,$m,$size-2*$m,$size-2*$m) }
  else{ $p=RoundRect $m $m ($size-2*$m) ($size-2*$m) ($size*0.18); $g.FillPath($bg,$p) }
  # Motiv: Mitte (32,32) auf Bildmitte, Breite ca. 70 % des Icons
  $s=$size*0.0126
  $g.TranslateTransform($size/2,$size/2); $g.ScaleTransform($s,$s); $g.TranslateTransform(-32,-32)
  $g.FillPath((New-Object System.Drawing.SolidBrush (C '#3d2417')),(RoundRect 4 10 56 44 8))
  $g.FillPath((New-Object System.Drawing.SolidBrush (C '#ece4d2')),(RoundRect 4 10 7 44 2))
  $fret=New-Object System.Drawing.Pen (C '#d3ccc1'),2.5
  foreach($x in 26,40,52){ $g.DrawLine($fret,$x,10,$x,54) }
  $str=New-Object System.Drawing.Pen (C '#b9b2a7'),1.4
  foreach($y in 18,27,37,46){ $g.DrawLine($str,4,$y,60,$y) }
  # Glut: radialer Verlauf #ffd27a -> #e0602a (45 %) -> transparent
  $ep=New-Object System.Drawing.Drawing2D.GraphicsPath; $ep.AddEllipse(17,16,32,32)
  $pb=New-Object System.Drawing.Drawing2D.PathGradientBrush $ep
  $cb=New-Object System.Drawing.Drawing2D.ColorBlend 3
  $cb.Colors=@((C '#e0602a' 0),(C '#e0602a'),(C '#ffd27a'))   # Positionen von aussen (0) nach innen (1)
  $cb.Positions=@([float]0,[float]0.55,[float]1)
  $pb.InterpolationColors=$cb; $pb.CenterPoint=New-Object System.Drawing.PointF 33,32
  $g.FillPath($pb,$ep)
  $g.FillEllipse((New-Object System.Drawing.SolidBrush (C '#fff4dc')),28,27,10,10)
  $g.Dispose(); $bmp.Save($file,[System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

$sizes=@{mdpi=48;hdpi=72;xhdpi=96;xxhdpi=144;xxxhdpi=192}
foreach($k in $sizes.Keys){
  Draw-Icon $sizes[$k] $false (Join-Path $Res "mipmap-$k\ic_launcher.png")
  Draw-Icon $sizes[$k] $true  (Join-Path $Res "mipmap-$k\ic_launcher_round.png")
  "mipmap-$k $($sizes[$k])px"
}
# Vorschau fuer die Kontrolle: gross, eckig und rund nebeneinander
$prev=Join-Path $env:TEMP 'ff-icon-preview'; New-Item -ItemType Directory -Force $prev | Out-Null
Draw-Icon 512 $false (Join-Path $prev 'square.png'); Draw-Icon 512 $true (Join-Path $prev 'round.png')
