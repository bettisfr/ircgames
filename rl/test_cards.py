"""The simulator agrees with the site's rules, for every game it trains:
python3 rl/test_cards.py [game ...] (replays deals the JS rules played, from
rl/trace_cards.mjs, comparing what each seat sees, and the points)."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from cards import GAMES, Deals, calling, declaring, layout, rich  # noqa: E402

root = Path(__file__).parent.parent
for name in sys.argv[1:] or GAMES:
    kind, seats = GAMES[name]
    traces = json.loads(subprocess.run(["node", "rl/trace_cards.mjs", name, "300"], cwd=root, capture_output=True,
                                       text=True, check=True).stdout)
    table = np.array([t["table"] for t in traces]).reshape(len(traces), -1)
    deals = Deals(kind, seats, np.array([t["hands"] for t in traces]), np.array([t["stock"] for t in traces]).reshape(len(traces), -1),
                  table, np.array([t["opening"] for t in traces]), rich(name), declaring(name), calling(name))
    size = layout(kind, seats, rich(name), calling(name))[1]
    step = 0
    while not deals.over:
        x = deals.observe()
        assert x.shape[1] == size
        for i, t in enumerate(traces):
            js = np.zeros(size, dtype=np.float32)
            for index, value in t["seen"][step]:
                js[index] = value
            assert np.allclose(js, x[i], atol=1e-4), f"{name} deal {i} step {step}: features differ at {np.flatnonzero(~np.isclose(js, x[i], atol=1e-4))}"
        deals.play(np.array([t["moves"][step] for t in traces]))
        step += 1
    assert step == len(traces[0]["moves"]), f"{name}: {step} plays, JS {len(traces[0]['moves'])}"
    assert (deals.score() == [t["points"] for t in traces]).all(), f"{name}: points differ"
    assert not deals.hands.any() and (deals.won.sum((1, 2)) == 40).all()

    # Shuffled deals, cards at random: always something to play, every card taken.
    rng = np.random.default_rng(1)
    deals = Deals.shuffle(name, 500, rng)
    while not deals.over:
        legal = deals.legal()
        assert (legal.sum(1) >= 1).all()
        deals.observe()
        deals.play(np.array([rng.choice(np.flatnonzero(row)) for row in legal]))
    assert (deals.won.sum((1, 2)) == 40).all()
    print(f"ok {name}: {len(traces)} JS deals replayed, 500 shuffled deals played", flush=True)
