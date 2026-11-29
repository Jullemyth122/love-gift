# The cats from Sketchfab

Both models are CC BY 4.0. They are credited in `lib/credits.ts`, which feeds the site footer and the Terms page, and in `public/models/CREDITS.txt`.

- **"An Animated Cat"** by Evil_Katz: https://sketchfab.com/3d-models/an-animated-cat-aec25699660043a29595f9572149d1e8
- **"Chibi Kitten With Bell - Tripo 3D vs SupaVoxel"** by Cato Berg: https://sketchfab.com/3d-models/chibi-kitten-with-bell-tripo-3d-vs-supavoxel-e75473f853184396ab630f4819b8350e
- **"3d modelling my cat: Fripouille"** by guillaume bolis: https://sketchfab.com/3d-models/3d-modelling-my-cat-fripouille-0ab14bf98e754f8d90fe1bf1c84ca66c

The original downloads and their license files are in `source/`. The folder is in `.vercelignore`, so it is never deployed.

## Rebuilding

Work in a scratch folder. Unzip the cat into `animated/` and the kitten into `chibi/`, copy these scripts next to them, create a `coats/` folder, then run:

1. `python posmap.py`: maps the cat's body texture to where each texel sits on its body (`posmap.npz`).
2. `python coats.py black gray white cream ginger brown-tabby silver-tabby tuxedo calico siamese`: writes the coat textures and the white whisker texture to `coats/`.
3. `python pack.py`: writes `cat-realistic.glb`, the artist's mesh, rig and 6 s washing clip with a WebP texture. Copy it to `public/models/cat-shorthair.v1.glb`.
4. `blender --background --factory-startup --python chibi_prep.py -- <folder> 0.03`: joins the kitten's 14 meshes and simplifies them from about 1.49M to 43k triangles (`chibi_dec.blend`, plus its vertex positions in `chibi_verts.npy`).
5. `blender --background --factory-startup --python chibi_rig.py -- <folder> <folder>\kitten.glb`: adds our rig, weights the mesh by position and keys the 4 s idle loop. Copy the result to `public/models/kitten.v1.glb`.
6. `blender --background --factory-startup --python dumpuv.py -- <folder>`: dumps the simplified kitten's UVs (`chibi_uv.npy`).
7. `python kitten_coats.py ginger gray black cream brown`: writes the kitten's coats, keeping its eyes, collar, bell and inner ears as painted.

Copy the `.webp` coats to `public/models/cat-coats/`. The house cat's coats keep their names; the kitten's are `kitten-<coat>.webp`.

Fripouille (the ginger-and-white cat who walks about): its download's body mesh doesn't match its skeleton (wrong units, modelled upside down), so:

8. `blender --background --factory-startup --python frip_rerig.py -- fripouille\scene.gltf frip_rerig.glb`: turns the body upright, rebuilds the skeleton from the mesh's own weights (each joint where a bone's weights meet its parent's; same names and hierarchy), re-skins it, and puts new eyeballs in the eye sockets.
9. `python glb_noao.py frip_rerig.glb cat-fripouille.v1.glb`: keeps only the base color texture (the extra maps drew the coat black in busy scenes) and repacks. Copy it to `public/models/`, and its base color as a 1024 WebP to `public/models/cat-coats/fripouille.webp`.

How the scene uses them is in `components/three/house-cats.ts` (the house cat and the kitten) and `components/three/cats.ts` (Fripouille's walk, and the long-haired breeds).
