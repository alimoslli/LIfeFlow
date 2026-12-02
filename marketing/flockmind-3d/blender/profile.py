# Render one frame with different EEVEE settings to see what costs the time (CPU/llvmpipe).
import sys, os, time
sys.argv = [sys.argv[0], "--", "--res", "50", "--samples", "16", "--no-char"]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, scene
scene.main()
sc = bpy.context.scene; ee = sc.eevee
sc.frame_set(100); scene.set_screen_frame(scene.env and __import__("env") and None or None, 100) if False else None
def run(label):
    sc.render.filepath = f"/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/prof_{label}.png"
    t = time.time(); bpy.ops.render.render(write_still=True); print("PROFILE", label, round(time.time() - t, 1), flush=True)
run("warm")
run("base")
ee.use_raytracing = False; run("no_rt")
ee.use_fast_gi = False; run("no_rt_no_gi")
sc.render.use_motion_blur = False; run("+no_mblur")
ee.use_bokeh_jittered = False; run("+no_jitter")
ee.shadow_resolution_scale = 0.5; run("+shadow_half")
ee.use_shadows = False; run("+no_shadows")
sc.camera.data.dof.use_dof = False; run("+no_dof")
ee.taa_render_samples = 1; run("+1sample")
