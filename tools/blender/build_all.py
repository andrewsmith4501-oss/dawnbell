"""Rebuild every Blender-made model into public/models/.
Run:  python tools/blender/build_all.py [name ...]   (needs `pip install bpy`, Python 3.13)
"""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.join(HERE, '..', '..', 'public', 'models')

import bpy  # noqa: E402,F401  (loads mathutils)
import wren  # noqa: E402

BUILDS = {'wren': wren.build}
try:
    import enemies  # noqa: E402
    BUILDS.update(enemies.BUILDS)
except ImportError:
    pass
try:
    import people  # noqa: E402
    BUILDS.update(people.BUILDS)
except ImportError:
    pass
try:
    import npcs  # noqa: E402
    BUILDS.update(npcs.BUILDS)
except ImportError:
    pass
try:
    import nature  # noqa: E402
    BUILDS.update(nature.BUILDS)
except ImportError:
    pass

try:
    import buildings  # noqa: E402
    BUILDS.update(buildings.BUILDS)
except ImportError:
    pass

try:
    import mount  # noqa: E402
    BUILDS.update(mount.BUILDS)
except ImportError:
    pass

if __name__ == '__main__':
    names = sys.argv[1:] or list(BUILDS)
    os.makedirs(OUT, exist_ok=True)
    for n in names:
        t = time.time()
        BUILDS[n](os.path.join(OUT, n + '.glb'))
        print(f'built {n} in {time.time() - t:.1f}s', os.path.getsize(os.path.join(OUT, n + '.glb')) // 1024, 'KB')
