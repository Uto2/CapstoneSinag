"""Extract the three premium GIF borders; preserve source timing and looping.

Requires Pillow. Original asset is kept unchanged.
"""
from pathlib import Path
from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
source = Image.open(root / 'assets/images/avatar-border/avatarboarder-preimum.gif')
outputs = [('celebration', (60, 50, 460, 450)),
           ('starlight', (460, 50, 860, 450)),
           ('peacock', (850, 50, 1210, 450))]
for name, box in outputs:
    frames, durations, cutouts = [], [], []
    for index in range(source.n_frames):
        source.seek(index)
        crop = source.convert('RGB').crop(box)
        # Reject the dim purple halo as well as the grid, including its pulse.
        r, g, b = crop.split()
        brightness = ImageChops.lighter(ImageChops.lighter(r, g), b)
        threshold = 145 if name == 'peacock' else 180
        alpha = brightness.point(lambda value: 255 if value >= threshold else 0)
        rgba = crop.convert('RGBA')
        rgba.putalpha(alpha)
        cutouts.append(rgba)
        durations.append(source.info.get('duration', 80))
    # One shared crop for the whole animation prevents resizing/centering jitter.
    bounds = [frame.getbbox() for frame in cutouts]
    bounds = [bound for bound in bounds if bound]
    union = (min(b[0] for b in bounds), min(b[1] for b in bounds),
             max(b[2] for b in bounds), max(b[3] for b in bounds))
    for rgba in cutouts:
        artwork = rgba.crop(union)
        scale = 392 / max(artwork.size)
        artwork = artwork.resize((round(artwork.width * scale), round(artwork.height * scale)), Image.Resampling.LANCZOS)
        centered = Image.new('RGBA', (400, 400))
        centered.paste(artwork, ((400 - artwork.width) // 2, (400 - artwork.height) // 2))
        transparent = centered.getchannel('A').point(lambda value: 255 if value < 200 else 0)
        indexed = centered.convert('RGB').quantize(colors=255)
        indexed.putpalette((indexed.getpalette() + [0] * 768)[:765] + [0, 0, 0])
        indexed.paste(255, mask=transparent)
        indexed.info['transparency'] = 255
        frames.append(indexed)
    target = root / f'assets/images/avatar-border/premium-{name}-v2.gif'
    frames[0].save(target, save_all=True, append_images=frames[1:], duration=durations,
                   loop=0, transparency=255, disposal=2, optimize=False)
    check = Image.open(target)
    assert check.n_frames == len(frames)
    assert sum(check.seek(i) or check.info['duration'] for i in range(check.n_frames)) == sum(durations)
    check.seek(0)
    assert check.convert('RGBA').getpixel((200, 200))[3] == 0
    print(f'{target.name}: {check.n_frames} frames, {sum(durations)} ms, transparent center')
    for index in range(check.n_frames):
        check.seek(index)
        assert check.convert('RGBA').getpixel((200, 200))[3] == 0
    check.seek(0)
    preview = Image.new('RGBA', check.size, '#FFF2D6')
    preview.alpha_composite(check.convert('RGBA'))
    preview.save(root / f'assets/images/avatar-border/premium-{name}-preview.png')
