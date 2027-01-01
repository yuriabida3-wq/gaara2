"""
TechPulse Studio — Optional Kaggle / Colab Free GPU Hero Loop Generator
Run on Kaggle (free 30 hrs/week T4/P100 GPU) or Google Colab to pre-render
seamless 6-second looping dark-tech 3D backdrop WebM files you can drop into:
  episodes/<episode-id>/assets/hero_loop.webm

Setup in Kaggle Notebook cell:
  !apt-get -qq update && apt-get -qq install -y blender ffmpeg
  !blender --background --python kaggle_hero_loops.py
"""
import math
import subprocess
from pathlib import Path


def render_with_blender(out_webm: Path):
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 180  # exact 6s loop
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Obsidian")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.008, 0.014, 0.028, 1.0)
        bg.inputs[1].default_value = 1.0

    # Procedural glowing torus rings representing AI compute cores
    for i in range(4):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=1.8 + i * 0.65,
            minor_radius=0.045,
            major_segments=96,
            minor_segments=24,
            location=(0, 0, 0),
        )
        obj = bpy.context.active_object
        obj.rotation_euler = (math.radians(28 + i * 19), math.radians(i * 33), 0)
        mat = bpy.data.materials.new(f"Glow_{i}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            color = (0.13, 0.83, 0.93, 1.0) if i % 2 == 0 else (0.55, 0.36, 0.96, 1.0)
            bsdf.inputs["Base Color"].default_value = color
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = color
                bsdf.inputs["Emission Strength"].default_value = 6.0 - i * 0.9
        obj.data.materials.append(mat)
        obj.keyframe_insert(data_path="rotation_euler", frame=1)
        obj.rotation_euler.z += math.pi * 2 * (1 if i % 2 == 0 else -1)
        obj.keyframe_insert(data_path="rotation_euler", frame=181)

    bpy.ops.object.camera_add(location=(0, -9.2, 1.8), rotation=(math.radians(79), 0, 0))
    scene.camera = bpy.context.active_object

    frames_dir = out_webm.parent / "_hero_frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(frames_dir / "frame_")
    bpy.ops.render.render(animation=True)

    subprocess.run(
        [
            "ffmpeg", "-y", "-framerate", "30",
            "-i", str(frames_dir / "frame_%04d.png"),
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-crf", "30", "-b:v", "0",
            str(out_webm),
        ],
        check=True,
    )
    print(f"[hero_loop] Saved seamless 6s GPU loop -> {out_webm}")


if __name__ == "__main__":
    try:
        render_with_blender(Path("hero_loop_9x16.webm"))
    except ImportError:
        print("Run inside Blender on Kaggle/Colab: blender --background --python notebooks/kaggle_hero_loops.py")
