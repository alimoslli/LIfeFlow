# Render one frame of the full scene with different settings to see what costs the time on this CPU.
import sys, os, time
sys.argv = [sys.argv[0], "--", "--res", "50", "--samples", "16"]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, scene
scene.main()
sc = bpy.context.scene; ee = sc.eevee
sc.frame_set(80)
ng = sc.compositing_node_group
df = [n for n in ng.nodes if n.bl_idname == "CompositorNodeDefocus"][0]
print("DEFOCUS", {k: getattr(df, k) for k in dir(df) if not k.startswith("_") and k in ("f_stop","blur_max","use_zbuffer","z_scale","use_preview","scene","bokeh","threshold","angle")})
def run(label):
    sc.render.filepath = f"/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/p2_{label}.png"
    t = time.time(); bpy.ops.render.render(write_still=True); print("PROFILE", label, round(time.time() - t, 1), flush=True)
run("warm"); run("base")
for ob in bpy.data.objects:
    if ob.type == "LIGHT": ob.data.use_shadow_jitter = False
run("nojitter")
bpy.data.objects["kicker"].data.use_shadow = False; run("no_kicker_shadow")
ee.shadow_resolution_scale = 0.4; run("shadow_res04")
ee.taa_render_samples = 8; run("8samples")
ng.links.remove(df.outputs[0].links[0]); run("no_defocus_8")
ee.use_shadows = False; ee.taa_render_samples = 16; run("noshadow16")
