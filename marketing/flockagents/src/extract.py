# Pull the app's drawing code out of the saved preview page, byte for byte, so the film draws with the same code.
import sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
L = (root / 'pages/perch.html').read_text().split('\n')
def lines(a, b): return '\n'.join(L[a - 1:b])  # 1-based, inclusive
assert L[41].strip() == '<script>' and L[478].startswith('</script><script>') and L[958].startswith('</script><script>')
core = lines(43, 478) + '\n' + lines(480, 958)            # PerchBirds (birdSvg), SPECIES, HOMES, tag/wrap/words, PERCHES
ui = lines(969, 987) + '\n' + lines(1007, 1065)           # flock, LOOK, homes, font/measure/label/knockedOut
assert 'function label(' in ui and 'function knockedOut(' in ui
(root / 'src/app-core.js').write_text('// Extracted verbatim from pages/perch.html (FlockAgents preview, same drawing code as the app).\n' + core + '\n')
(root / 'src/app-ui.js').write_text('// Extracted verbatim from pages/perch.html (the label, battery and knocked-out drawing).\nfunction makeAppUI() {\n  let g = null, Z = 1.5, style = "placard"; const sprites = {};\n' + ui + '\n  return { set(ctx, z) { g = ctx; Z = z; }, setBattery(b) { battery = b; }, label, measure, knockedOut, sprites, flock, LOOK, homes };\n}\n')
print('ok', len(core), len(ui))
