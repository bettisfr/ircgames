"""The simulator agrees with the site's rules: python3 rl/test_briscola.py
(replays deals the JS rules played, from rl/trace.mjs)."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from briscola import Deals, POINTS  # noqa: E402

root = Path(__file__).parent.parent
traces = json.loads(subprocess.run(["node", "rl/trace.mjs", "500"], cwd=root, capture_output=True, text=True, check=True).stdout)
deals = Deals(np.array([t["hands"] for t in traces]), np.array([t["stock"] for t in traces]), np.array([t["opening"] for t in traces]), memory=True)
assert (deals.trump == [t["trump"] for t in traces]).all()
for step in range(40):
    x = deals.observe()
    for i, t in enumerate(traces):
        js = np.zeros(x.shape[1], dtype=np.float32)
        for index, value in t["seen"][step]:
            js[index] = value
        assert np.allclose(js, x[i], atol=1e-4), f"deal {i} step {step}: features differ at {np.flatnonzero(~np.isclose(js, x[i], atol=1e-4))}"
    deals.play(np.array([t["moves"][step] for t in traces]))
    if step % 2:
        assert (deals.turn == [t["leaders"][step // 2] for t in traces]).all(), f"trick {step // 2}: winners differ"
assert deals.over
assert (deals.points == [t["points"] for t in traces]).all(), "points differ"
assert (deals.points.sum(1) == 120).all()
assert not deals.hands.any() and (deals.won.sum((1, 2)) == 40).all()

# Shuffled deals: legal throughout, 120 points, the trump card drawn last.
rng = np.random.default_rng(1)
deals = Deals.shuffle(1000, rng)
while not deals.over:
    legal = deals.legal()
    assert (legal.sum(1) >= 1).all()
    cards = np.array([rng.choice(np.flatnonzero(row)) for row in legal])
    x = deals.observe()
    assert x.shape[1] == 209 and (x[:, :40] == legal).all()
    deals.play(cards)
assert (deals.points.sum(1) == 120).all() and (POINTS.sum() == 120)
print("ok: 500 JS deals replayed (features as the JS bot sees them), 1000 shuffled deals played")
