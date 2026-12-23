"""Asso pigliatutto by self-play (PPO), deals simulated on the GPU, as rl/traversone.py:
python rl/asso.py --out rl/runs/asso2 --seats 2      (or 4, in pairs)
python rl/asso.py --test     (agrees with the site's rules: replays traces of rl/asso-net.mjs)

The rules are the table's defaults (docs/games/cards/asso.js): a card takes one card of
its value, no sums; an ace takes the whole table, which is no scopa; the re bello counts.
With two cards of the value on the table the capture is the one worth most (bestCapture
in card-net.js). The policy sees what a player sees (rl/asso-net.mjs lays it out the
same); the critic, used in training alone, also sees the other hands.
"""
import argparse
import copy
import json
import subprocess
import time
from pathlib import Path

import torch

from traversone import export, mlp, pick, update

FEATURES = 171   # hand 40, table 40, taken by its side 40, by the other 40, scalars 7, who opened 4
RANK = torch.arange(40) % 10 + 1
SUIT = torch.arange(40) // 10
PRIMIERA = torch.tensor([[0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10][r] for r in RANK])
WORTH = torch.tensor([1 + 2 * (c < 10) + 10 * (c == 6) + 3 * (c == 9) + {7: 3, 6: 2, 1: 1}.get(c % 10 + 1, 0) for c in range(40)])


class Deals:
    def __init__(self, seats, decks, opening):
        """decks: (n, 40) in the order dealt: three each a card at a time from the opener, the table's four, the stock."""
        self.d = d = decks.device
        self.n = n = len(decks)
        self.seats, self.opening = seats, opening
        self.rows = torch.arange(n, device=d)
        self.rank, self.primiera, self.worth = RANK.to(d), PRIMIERA.to(d), WORTH.to(d)
        self.hands = torch.zeros(n, seats, 40, dtype=torch.bool, device=d)
        self.table = torch.zeros(n, 40, dtype=torch.bool, device=d).scatter_(1, decks[:, 3 * seats:3 * seats + 4], True)
        self.stock = torch.cat([decks[:, :3 * seats], decks[:, 3 * seats + 4:]], 1)   # the first hands are dealt from it
        self.dealt = 0
        self.won = torch.zeros(n, 2, 40, dtype=torch.bool, device=d)
        self.sweeps = torch.zeros(n, 2, device=d)
        self.last = torch.full((n,), -1, device=d)
        self.plays = 0
        self.deal()

    @classmethod
    def shuffle(cls, seats, n, d):
        decks = torch.rand(n, 40, device=d).argsort(1)
        while True:   # no ace on the table at the start
            again = (decks[:, 3 * seats:3 * seats + 4] % 10 == 0).any(1)
            if not again.any():
                break
            decks[again] = torch.rand(int(again.sum()), 40, device=d).argsort(1)
        return cls(seats, decks, torch.randint(seats, (n,), device=d))

    def deal(self):
        for index in range(3 * self.seats):
            self.hands[self.rows, (self.opening + index) % self.seats, self.stock[:, self.dealt + index]] = True
        self.dealt += 3 * self.seats

    @property
    def over(self):
        return self.plays == 36

    @property
    def turn(self):
        return (self.opening + self.plays) % self.seats

    def legal(self):
        return self.hands[self.rows, self.turn]

    def observe(self):
        n, d, seat = self.n, self.d, self.turn
        side = seat % 2
        order = (seat[:, None] + torch.arange(self.seats, device=d)) % self.seats
        hands = self.hands[self.rows[:, None], order]
        mine, theirs = self.won[self.rows, side], self.won[self.rows, 1 - side]
        x = torch.zeros(n, FEATURES, device=d)
        x[:, :40], x[:, 40:80], x[:, 80:120], x[:, 120:160] = hands[:, 0].float(), self.table.float(), mine.float(), theirs.float()
        x[:, 160] = (36 - self.dealt) / 36
        x[:, 161] = self.sweeps[self.rows, side] / 5
        x[:, 162] = self.sweeps[self.rows, 1 - side] / 5
        x[:, 163] = ((self.last >= 0) & (self.last % 2 == side)).float()
        x[:, 164] = ((self.last >= 0) & (self.last % 2 != side)).float()
        x[:, 165] = (3 - self.plays // self.seats % 3) / 3
        x[:, 166] = self.table.sum(1) / 10
        x[self.rows, 167 + (self.opening - seat) % self.seats] = 1
        return x, hands[:, 1:].flatten(1)

    def play(self, cards):
        rows, seat = self.rows, self.turn
        side = seat % 2
        self.hands[rows, seat, cards] = False
        self.plays += 1
        value = self.rank[cards]
        equal = self.table & (self.rank[None] == value[:, None])
        has = equal.any(1)
        best = torch.where(equal, self.worth, -1).argmax(1)
        taken = torch.zeros_like(self.table)
        taken[rows, best] = has
        everything = (value == 1) & ~has & self.table.any(1)   # an ace takes the table
        taken |= self.table & everything[:, None]
        took = has | everything
        self.table &= ~taken
        self.table[rows, cards] |= ~took
        self.won[rows, side] |= taken
        self.won[rows, side, cards] |= took
        self.last = torch.where(took, seat, self.last)
        if self.plays < 36:
            self.sweeps[rows, side] += (has & ~self.table.any(1)).float()
        if self.plays % (3 * self.seats) == 0:
            if self.plays < 36:
                self.deal()
            else:   # what is left goes to whoever took last (nobody: to no side, as good as never)
                self.won[rows, self.last.clamp(min=0) % 2] |= self.table
                self.table[:] = False

    def score(self):
        """(n, 2) each side's points."""
        more = lambda v: torch.stack([v[:, 0] > v[:, 1], v[:, 1] > v[:, 0]], 1).float()
        best = (self.won * self.primiera).view(self.n, 2, 4, 10).max(3).values
        prime = torch.where((best > 0).all(2), best.sum(2), 0)
        return (more(self.won.sum(2)) + more(self.won[:, :, :10].sum(2)) + self.won[:, :, 6].float() + more(prime)
                + self.sweeps + self.won[:, :, 9].float())

    def reward(self):
        points = self.score()
        return (points - points.flip(1)) / 5


@torch.no_grad()
def collect(net, critic, old, seats, n, d):
    deals = Deals.shuffle(seats, n, d)
    alone = torch.arange(n, device=d) < n // 2
    ours = torch.randint(2, (n,), device=d)
    turns = 36 // seats
    keep = {key: [] for key in ("x", "hidden", "mask", "card", "logp", "value")}
    value = torch.zeros(n, seats, turns + 1, device=d)
    spots = []
    while not deals.over:
        seat, k = deals.turn, deals.plays // seats
        x, hidden = deals.observe()
        mask = deals.legal()
        cards, logp = pick(net, x, mask)
        learning = alone | (seat % 2 == ours)
        other, _ = pick(old, x[n // 2:], mask[n // 2:])
        cards[n // 2:] = torch.where(learning[n // 2:], cards[n // 2:], other)
        guess = critic(torch.cat([x, hidden.float()], 1)).squeeze(1)
        value[deals.rows, seat, k] = guess
        for key, item in zip(keep, (x.half(), hidden, mask, cards, logp, guess)):
            keep[key].append(item)
        spots.append((seat, k, learning))
        deals.play(cards)
    value[:, :, turns] = deals.reward()[:, torch.arange(seats, device=d) % 2]
    delta = value[:, :, 1:] - value[:, :, :-1]
    adv, run = torch.zeros_like(delta), 0
    for k in reversed(range(turns)):
        run = delta[:, :, k] + .95 * run
        adv[:, :, k] = run
    keep["adv"] = [adv[deals.rows, seat, k] for seat, k, _ in spots]
    learning = torch.cat([item for _, _, item in spots])
    data = {key: torch.cat(items)[learning] for key, items in keep.items()}
    data["ret"] = data["adv"] + data["value"]
    return data


@torch.no_grad()
def match(net, other, seats, n, d):
    """The share of deals net wins (greedy) against other (None: random), and the points of each."""
    deals = Deals.shuffle(seats, n, d)
    side = torch.arange(n, device=d) % 2
    while not deals.over:
        mine = deals.turn % 2 == side
        x, _ = deals.observe()
        mask = deals.legal()
        theirs = torch.multinomial(mask.float(), 1).squeeze(1) if other is None else pick(other, x, mask, True)[0]
        deals.play(torch.where(mine, pick(net, x, mask, True)[0], theirs))
    points = deals.score()
    us, them = points[deals.rows, side], points[deals.rows, 1 - side]
    share = ((us > them).float() + .5 * (us == them)).mean().item()
    return f"{100 * share:.1f}% ({us.mean().item():.2f} v {them.mean().item():.2f})"


def test():
    here = Path(__file__).parent
    for seats in (2, 4):
        traces = json.loads(subprocess.run(["node", "--no-warnings", here / "asso-net.mjs", "trace", str(seats), "400"],
                                           capture_output=True, text=True, check=True).stdout)
        n = len(traces)
        deals = Deals(seats, torch.tensor([t["deck"] for t in traces]), torch.tensor([t["opening"] for t in traces]))
        while not deals.over:
            step = deals.plays
            x, _ = deals.observe()
            js = torch.zeros(n, FEATURES)
            for i, t in enumerate(traces):
                assert int(deals.turn[i]) == t["turns"][step]
                for index, value in t["seen"][step]:
                    js[i, index] = value
            off = (js - x).abs().gt(1e-4).nonzero()
            assert not len(off), f"{seats} seats, step {step}: features {sorted(set(off[:, 1].tolist()))}"
            deals.play(torch.tensor([t["moves"][step] for t in traces]))
        assert deals.score().tolist() == [t["points"] for t in traces], "points"
        assert (deals.won.sum((1, 2)) == 40).all()
        print(f"ok {seats} seats: {n} deals of the site's rules replayed, same view, captures and points")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--out")
    parser.add_argument("--seats", type=int, default=2)
    parser.add_argument("--minutes", type=float, default=120)
    parser.add_argument("--iters", type=int, default=10**9)
    parser.add_argument("--deals", type=int, default=8192)
    parser.add_argument("--hidden", type=int, default=256)
    parser.add_argument("--depth", type=int, default=3)
    parser.add_argument("--lr", type=float, default=5e-4)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--minibatch", type=int, default=16384)
    parser.add_argument("--clip", type=float, default=.2)
    parser.add_argument("--entropy", type=float, default=.015)
    parser.add_argument("--every", type=int, default=100)
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args()
    if args.test:
        return test()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    d = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(args.seed)
    torch.set_float32_matmul_precision("high")
    net = mlp(FEATURES, args.hidden, args.depth, 40).to(d)
    critic = mlp(FEATURES + 40 * (args.seats - 1), 512, 3, 1).to(d)
    optimizer = torch.optim.Adam([*net.parameters(), *critic.parameters()], lr=args.lr)
    pool = [copy.deepcopy(net)]
    print(f"device {d}, {sum(p.numel() for p in net.parameters())} weights", flush=True)
    started, it, done = time.time(), 0, 0
    while done < 1 and it < args.iters:
        it += 1
        done = (time.time() - started) / 60 / args.minutes
        optimizer.param_groups[0]["lr"] = args.lr * max(.05, 1 - done)
        old = pool[torch.randint(len(pool), (1,)).item()]
        data = collect(net, critic, old, args.seats, args.deals, d)
        value, spread = update(net, critic, optimizer, data, args, args.entropy * max(.1, 1 - done))
        if it % args.every == 0 or done >= 1:
            pool = [*pool, copy.deepcopy(net)][-30:]
            print(f"it {it} {time.time() - started:.0f}s value {value:.3f} entropy {spread:.3f} random {match(net, None, args.seats, 20000, d)} "
                  f"oldest {match(net, pool[0], args.seats, 20000, d)}", flush=True)
            torch.save({"net": net.state_dict(), "critic": critic.state_dict(), "optimizer": optimizer.state_dict(), "it": it}, out / "checkpoint.pt")
            export(net, out / "weights.json", FEATURES)
    print("END", flush=True)


if __name__ == "__main__":
    main()
