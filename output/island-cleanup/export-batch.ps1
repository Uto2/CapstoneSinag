param([string]$Manifest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
public static class IslandExport {
  public static string Export(string source, string destination) {
    using (var input = new Bitmap(source)) {
      int left=input.Width, top=input.Height, right=-1, bottom=-1;
      for (int y=0;y<input.Height;y++) for (int x=0;x<input.Width;x++) {
        if (input.GetPixel(x,y).A > 8) {
          left=Math.Min(left,x); right=Math.Max(right,x);
          top=Math.Min(top,y); bottom=Math.Max(bottom,y);
        }
      }
      if (right<left) throw new Exception("Empty artwork: "+source);
      int w=right-left+1, h=bottom-top+1;
      double scale=778.0/Math.Max(w,h);
      int dw=(int)Math.Round(w*scale), dh=(int)Math.Round(h*scale);
      using (var result=new Bitmap(1024,1024,PixelFormat.Format32bppArgb)) {
        using (var g=Graphics.FromImage(result)) {
          g.Clear(Color.Transparent);
          g.CompositingMode=CompositingMode.SourceCopy;
          g.CompositingQuality=CompositingQuality.HighQuality;
          g.InterpolationMode=InterpolationMode.HighQualityBicubic;
          g.PixelOffsetMode=PixelOffsetMode.HighQuality;
          g.DrawImage(input,new Rectangle((1024-dw)/2,(1024-dh)/2,dw,dh),left,top,w,h,GraphicsUnit.Pixel);
        }
        result.Save(destination,ImageFormat.Png);
      }
      return destination+" | 1024x1024 RGBA | artwork "+dw+"x"+dh;
    }
  }
}
'@
$entries = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
foreach ($entry in $entries) {
  [IslandExport]::Export($entry.source, $entry.destination)
}
