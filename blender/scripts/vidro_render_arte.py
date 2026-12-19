# Arte do herói: o conjunto de vidro numa tomada baixa e larga, fundo azul-noite, chão que reflete.
# Roda com: blender -b blender/xadrez-vidro.blend --python blender/scripts/vidro_render_arte.py -- <saida.png> <largura> <altura> <amostras>
#            [cam_x cam_y cam_z shift_x lente shift_y]
# Herói do site:   ... -- blender/renders/heroi-vidro.png 2560 1600 256 6.5 -12.5 7.6 -0.66 40 0.02
# Close das peças: ... -- blender/renders/close-vidro.png 1600 1200 192 3.2 -7.6 1.9 0.0 85 0.08
# Não salva o .blend: as mudanças (chão, luzes, câmera, lances) ficam só na memória do render.
import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
out, W, H, SPP = argv[0], int(argv[1]), int(argv[2]), int(argv[3])
cam_x = float(argv[4]) if len(argv) > 4 else 7.2
cam_y = float(argv[5]) if len(argv) > 5 else -9.0
cam_z = float(argv[6]) if len(argv) > 6 else 2.4
shift = float(argv[7]) if len(argv) > 7 else -0.2
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences  # só em memória: as preferências salvas não mudam
    for t in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = t
            prefs.get_devices()
            for d in prefs.devices: d.use = (d.type != 'CPU')
            break
        except Exception:
            pass
    sc.cycles.device = 'GPU'
except Exception as e:
    print('GPU indisponível', e)
sc.cycles.samples = SPP
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.film_transparent = False
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass

# as peças avulsas (a fileira de modelos) ficam fora da foto
for o in bpy.data.collections['COL_Vidro_Pecas'].objects: o.hide_render = True

# a placa de vidro não faz sombra nas casas logo abaixo dela (no Cycles, luz atravessando vidro é cáustica)
bpy.data.objects['SM_Vidro_Tabuleiro'].visible_shadow = False

# um lance de abertura: 1.e4 e5 2.Cf3, para o tabuleiro parecer uma partida
def mv(name, x=None, y=None):
    o = bpy.data.objects[name]
    if x is not None: o.location.x = x
    if y is not None: o.location.y = y
mv('LD_Peao_e2', y=-0.5); mv('LD_Peao_e7', y=0.5); mv('LD_Cavalo_g1', x=1.5, y=-1.5)

# fundo visto pela câmera: azul-noite da paleta; a iluminação continua vindo do HDR
w = sc.world.node_tree
bgs = [n for n in w.nodes if n.type == 'BACKGROUND']
for n in bgs:
    if n.inputs['Color'].is_linked is False:
        n.inputs['Color'].default_value = (0.004, 0.006, 0.010, 1)
        n.inputs['Strength'].default_value = 1.0

# chão escuro que reflete
bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.80))
chao = bpy.context.object; chao.name = 'ART_Chao'
m = bpy.data.materials.new('ART_Chao'); m.use_nodes = True
p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
p.inputs['Base Color'].default_value = (0.002, 0.003, 0.005, 1)
p.inputs['Roughness'].default_value = 0.9
try: p.inputs['Specular IOR Level'].default_value = 0.12
except Exception: pass
chao.data.materials.append(m)

# luzes: recorte por trás à direita (azul-frio) e um preenchimento suave à esquerda
def area(name, loc, energy, size, color):
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.object; l.name = name
    l.data.energy = energy; l.data.size = size; l.data.color = color
    d = Vector((0, 0, 0.6)) - l.location
    l.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
area('ART_Recorte', (4.0, 9.5, 8.5), 2600, 5, (0.75, 0.86, 1.0))
area('ART_Chave', (-7.5, -6.0, 6.5), 900, 8, (1.0, 0.95, 0.9))
area('ART_Topo', (0.0, 0.0, 10.0), 350, 10, (0.85, 0.9, 1.0))

# câmera baixa, lente longa, foco no rei branco
cam = sc.camera
cam.location = (cam_x, cam_y, cam_z)
alvo = Vector((0.2, 0.2, 0.55))
cam.rotation_euler = (alvo - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.lens = float(argv[8]) if len(argv) > 8 else 58
cam.data.shift_x = shift
cam.data.shift_y = float(argv[9]) if len(argv) > 9 else 0.04
cam.data.dof.use_dof = True
cam.data.dof.focus_object = bpy.data.objects['LD_Rei_e1']
cam.data.dof.aperture_fstop = 3.2
sc.render.filepath = out
sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print('SALVO', out)
