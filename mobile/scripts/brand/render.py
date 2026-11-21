"""Render committed vector originals to native assets. Requires ImageMagick `convert`."""
from pathlib import Path
import subprocess
root=Path(__file__).resolve().parents[2]
mark=root/'assets/brand/dawak-mark.svg'
source=mark.read_text()
icon=source.replace('<title>', '<rect width="1024" height="1024" fill="#0b6354"/><title>',1)
icon_path=root/'assets/brand/dawak-icon.svg';icon_path.write_text(icon)
for svg,target in [(mark,'dawak-adaptive-foreground.png'),(mark,'dawak-splash.png'),(icon_path,'dawak-icon.png')]:
 subprocess.run(['convert','-background','none',str(svg),'-strip',('PNG24:' if target=='dawak-icon.png' else 'PNG32:')+str(root/'assets'/target)],check=True)
# The old Expo placeholder is replaced too, so fallback consumers use the same identity.
(root/'assets/icon.png').write_bytes((root/'assets/dawak-icon.png').read_bytes())
