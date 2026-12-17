"""Packs trained weights for the site: python3 rl/pack.py weights.json docs/games/cards/briscola-net.json

Each layer's weights go as signed bytes, one scale per row (a row's largest weight
is 127), base64; the biases stay as numbers. About an eighth of the plain JSON."""
import base64
import json
import sys

import numpy as np

source, target = sys.argv[1:3]
data = json.load(open(source))
layers = []
for layer in data["layers"]:
    w = np.array(layer["w"], dtype=np.float32)
    scale = np.abs(w).max(1) / 127
    scale[scale == 0] = 1
    q = np.round(w / scale[:, None]).astype(np.int8)
    layers.append({"rows": w.shape[0], "cols": w.shape[1], "scale": [float(f"{s:.6g}") for s in scale],
                   "w": base64.b64encode(q.tobytes()).decode(), "b": [round(float(b), 5) for b in layer["b"]]})
# A tressette net trained seeing the declarations says so (card-net.js reads them then).
extra = {"declarations": True} if "--declarations" in sys.argv else {}
json.dump({"features": data["features"], **extra, "layers": layers}, open(target, "w"), separators=(",", ":"))
