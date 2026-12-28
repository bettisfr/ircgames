"""Asso pigliatutto and rubamazzo by self-play (PPO), deals simulated on the GPU, by the recipe of rl/pairs.py:
python rl/fishing.py --game asso --seats 2 --out rl/runs/asso2      (or rubamazzo; 4 seats: in pairs)
python rl/fishing.py --test     (agrees with the site's rules: replays traces of rl/fishing-net.mjs)

The policy sees only what a player sees (rl/fishing-net.mjs lays it out the same), who
played each card included, and since when; the critic, used in training alone, also sees
the other hands. A rule picks the capture: in asso pigliatutto the one worth most
(rl/asso.py), in rubamazzo the steal, whenever there is one. In rubamazzo suits do not
matter, so the network sees and picks ranks.
"""
import argparse
import copy
import json
import random
import subprocess
import time
from pathlib import Path

import torch

import asso
from traversone import export, mlp, pick, update


class Game(asso.Deals):
    def __init__(self, *args):
        super().__init__(*args)
        n, d = self.n, self.d
        self.played = torch.zeros(n, self.seats, 40, dtype=torch.bool, device=d)
        self.lately = torch.zeros(n, self.seats, 10, device=d)   # by rank, since the last three cards were dealt
        self.start()

    def start(self):
        pass

    def step(self, action):
        cards = self.card(action)
        seat = self.turn
        self.played[self.rows, seat, cards] = True
        self.lately[self.rows, seat, cards % 10] += 1
        self.play(cards)
        if self.plays % (3 * self.seats) == 0:
            self.lately[:] = 0

    def around(self, what):
        """what (n, seats, k), from the player on turn round, as (n, 4 k): empty seats at zero."""
        order = (self.turn[:, None] + torch.arange(self.seats, device=self.d)) % self.seats
        out = torch.zeros(self.n, 4, what.shape[2], device=self.d)
        out[:, :self.seats] = what[self.rows[:, None], order].float()
        return out.flatten(1)

    def hidden(self):
        order = (self.turn[:, None] + torch.arange(1, self.seats, device=self.d)) % self.seats
        return self.hands[self.rows[:, None], order].flatten(1)

    def ranks(self, cards):
        return cards.view(self.n, 4, 10).sum(1)

    def moment(self):
        """Who took last, the table's size, the stock, the cards in hand, who opened: 11."""
        n, d, side = self.n, self.d, self.turn % 2
        since = self.plays % (3 * self.seats) // self.seats
        out = torch.zeros(n, 11, device=d)
        out[:, 0] = ((self.last >= 0) & (self.last % 2 == side)).float()
        out[:, 1] = ((self.last >= 0) & (self.last % 2 != side)).float()
        out[:, 2] = self.table.sum(1) / 10
        out[:, 3] = (36 - self.dealt) / 36
        out[:, 4 + 2 - since] = 1
        out[self.rows, 7 + (self.opening - self.turn) % self.seats] = 1
        return out

    def unseen(self):
        return 4 - self.ranks(self.hands[self.rows, self.turn] | self.table | self.won.any(1))


class Asso(Game):
    actions, features = 40, 395

    def card(self, action):
        return action

    def mask(self):
        return self.legal()

    def observe(self):
        r, side = self.rows, self.turn % 2
        size = self.table.sum(1)
        alone = self.ranks(self.table) * (size == 1)[:, None]
        rest = torch.stack([self.sweeps[r, side] / 5, self.sweeps[r, 1 - side] / 5, (self.table & (self.rank == 1)).any(1).float(), (size == 0).float()], 1)
        return torch.cat([self.legal().float(), self.won[r, side].float(), self.won[r, 1 - side].float(), self.table.float(), self.around(self.played),
                          self.around(self.lately), self.unseen() / 4, alone.float(), rest, self.moment()], 1), self.hidden()

    def reward(self):
        points = self.score()
        gap = points - points.flip(1)
        return .5 * gap.sign() + gap / 8


class Rubamazzo(Game):
    actions, features = 10, 206

    @classmethod
    def shuffle(cls, seats, n, d):   # an ace on the table is as good as any card
        return cls(seats, torch.rand(n, 40, device=d).argsort(1), torch.randint(seats, (n,), device=d))

    def start(self):
        self.top = torch.full((self.n, 2), -1, device=self.d)   # the rank (0-9) in sight on each pile

    def mask(self):
        return self.ranks(self.legal()) > 0

    def card(self, action):
        hand = self.legal() & (self.rank[None] == action[:, None] + 1)
        return hand.float().argmax(1)

    def observe(self):
        r, side = self.rows, self.turn % 2
        hand, table, unseen = self.ranks(self.legal()), self.ranks(self.table), self.unseen()
        tops = torch.zeros(self.n, 2, 11, device=self.d)
        ours, theirs = self.top[r, side], self.top[r, 1 - side]
        tops[r, 0, ours], tops[r, 1, theirs] = 1, 1   # -1, no pile, falls in the last place, which is left out
        size = self.won.sum(2) / 40
        left = torch.stack([torch.where(top >= 0, unseen[r, top], 0) / 4 for top in (ours, theirs)], 1)
        rest = torch.stack([size[r, side], size[r, 1 - side], size[r, side] - size[r, 1 - side]], 1)
        above = lambda count, most: torch.cat([count >= k for k in range(1, most + 1)], 1).float()
        return torch.cat([above(hand, 2), above(table, 2), above(unseen, 4), tops[:, :, :10].flatten(1), (hand > 0) * tops[:, 1, :10], left, rest,
                          self.around(self.played.view(self.n, self.seats, 4, 10).sum(2)) / 4, self.around(self.lately) / 3, self.moment()], 1), self.hidden()

    def play(self, cards):
        rows, seat = self.rows, self.turn
        side, value = seat % 2, cards % 10
        self.hands[rows, seat, cards] = False
        self.plays += 1
        steal = self.top[rows, 1 - side] == value
        equal = self.table & (self.rank[None] == value[:, None] + 1) & ~steal[:, None]
        has = equal.any(1)
        taken = torch.zeros_like(self.table)
        taken[rows, equal.float().argmax(1)] = has
        took = steal | has
        self.table &= ~taken
        self.table[rows, cards] |= ~took
        self.won[rows, side] |= taken | (self.won[rows, 1 - side] & steal[:, None])
        self.won[rows, 1 - side] &= ~steal[:, None]
        self.won[rows, side, cards] |= took
        self.top[rows, side] = torch.where(took, value, self.top[rows, side])
        self.top[rows, 1 - side] = torch.where(steal, -1, self.top[rows, 1 - side])
        self.last = torch.where(took, seat, self.last)
        if self.plays == 36:
            self.won[rows, self.last.clamp(min=0) % 2] |= self.table
            self.table[:] = False
        elif self.plays % (3 * self.seats) == 0:
            self.deal()

    def score(self):
        size = self.won.sum(2)
        return (size > size.flip(1)).float()

    def reward(self):
        size = self.won.sum(2)
        gap = (size - size.flip(1)).float()
        return .8 * gap.sign() + gap / 80


GAMES = {"asso": Asso, "rubamazzo": Rubamazzo}


@torch.no_grad()
def collect(game, net, critic, old, seats, n, d):
    deals = game.shuffle(seats, n, d)
    alone = torch.arange(n, device=d) < n // 2
    ours = torch.randint(2, (n,), device=d)
    turns = 36 // seats
    keep = {key: [] for key in ("x", "hidden", "mask", "card", "logp", "value")}
    value = torch.zeros(n, seats, turns + 1, device=d)
    spots = []
    while not deals.over:
        seat, k = deals.turn, deals.plays // seats
        x, hidden = deals.observe()
        mask = deals.mask()
        cards, logp = pick(net, x, mask)
        learning = alone | (seat % 2 == ours)
        other, _ = pick(old, x[n // 2:], mask[n // 2:])
        cards[n // 2:] = torch.where(learning[n // 2:], cards[n // 2:], other)
        guess = critic(torch.cat([x, hidden.float()], 1)).squeeze(1)
        value[deals.rows, seat, k] = guess
        for key, item in zip(keep, (x.half(), hidden, mask, cards, logp, guess)):
            keep[key].append(item)
        spots.append((seat, k, learning & (mask.sum(1) > 1)))   # a forced card teaches nothing
        deals.step(cards)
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
def match(game, net, other, seats, n, d):
    """The share of deals net wins (greedy) against other (None: random)."""
    deals = game.shuffle(seats, n, d)
    side = torch.arange(n, device=d) % 2
    while not deals.over:
        mine = deals.turn % 2 == side
        x, _ = deals.observe()
        mask = deals.mask()
        theirs = torch.multinomial(mask.float(), 1).squeeze(1) if other is None else pick(other, x, mask, True)[0]
        deals.step(torch.where(mine, pick(net, x, mask, True)[0], theirs))
    points = deals.score()
    us, them = points[deals.rows, side], points[deals.rows, 1 - side]
    return f"{100 * ((us > them).float() + .5 * (us == them)).mean().item():.1f}%"


def test():
    here = Path(__file__).parent
    for name, game in GAMES.items():
        for seats in (2, 4):
            traces = json.loads(subprocess.run(["node", "--no-warnings", here / "fishing-net.mjs", "trace", name, str(seats), "400"],
                                               capture_output=True, text=True, check=True).stdout)
            n = len(traces)
            deals = game(seats, torch.tensor([t["deck"] for t in traces]), torch.tensor([t["opening"] for t in traces]))
            while not deals.over:
                step = deals.plays
                x, _ = deals.observe()
                assert x.shape[1] == game.features, x.shape
                mask, js = deals.mask(), torch.zeros(n, game.features)
                for i, t in enumerate(traces):
                    assert int(deals.turn[i]) == t["turns"][step]
                    assert mask[i].nonzero().flatten().tolist() == t["legal"][step]
                    for index, value in t["seen"][step]:
                        js[i, index] = value
                off = (js - x).abs().gt(1e-4).nonzero()
                assert not len(off), f"{name} {seats}, step {step}: features {sorted(set(off[:, 1].tolist()))}"
                deals.step(torch.tensor([t["moves"][step] for t in traces]))
            assert deals.score().tolist() == [t["points"] for t in traces], "points"
            assert (deals.won.sum((1, 2)) == 40).all()
            print(f"ok {name}, {seats} seats: {n} deals of the site's rules replayed, same view, captures and points", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--game", choices=list(GAMES))
    parser.add_argument("--seats", type=int, default=2)
    parser.add_argument("--out")
    parser.add_argument("--init", help="a checkpoint.pt to go on from")
    parser.add_argument("--minutes", type=float, default=300)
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
    game, out = GAMES[args.game], Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    d = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(args.seed)
    random.seed(args.seed)
    torch.set_float32_matmul_precision("high")
    net = mlp(game.features, args.hidden, args.depth, game.actions).to(d)
    critic = mlp(game.features + 40 * (args.seats - 1), 512, 3, 1).to(d)
    optimizer = torch.optim.Adam([*net.parameters(), *critic.parameters()], lr=args.lr)
    if args.init:
        saved = torch.load(args.init, map_location=d)
        net.load_state_dict(saved["net"])
        critic.load_state_dict(saved["critic"])
    pool = [copy.deepcopy(net)]
    print(f"{args.game}, {args.seats} seats, device {d}, {sum(p.numel() for p in net.parameters())} weights", flush=True)
    started, it, done = time.time(), 0, 0
    while done < 1 and it < args.iters:
        it += 1
        done = (time.time() - started) / 60 / args.minutes
        optimizer.param_groups[0]["lr"] = args.lr * max(.05, 1 - done)
        data = collect(game, net, critic, random.choice(pool), args.seats, args.deals, d)
        value, spread = update(net, critic, optimizer, data, args, args.entropy * max(.1, 1 - done))
        if it % args.every == 0 or done >= 1:
            print(f"it {it} {time.time() - started:.0f}s value {value:.3f} entropy {spread:.3f} random {match(game, net, None, args.seats, 20000, d)} "
                  f"middle {match(game, net, pool[len(pool) // 2], args.seats, 20000, d)}", flush=True)
            pool.append(copy.deepcopy(net))
            if len(pool) > 40:   # copies of every age, more of the recent ones
                pool.pop(random.randrange(len(pool) - 10))
            torch.save({"net": net.state_dict(), "critic": critic.state_dict(), "it": it}, out / "checkpoint.tmp")
            (out / "checkpoint.tmp").rename(out / "checkpoint.pt")
            export(net, out / "weights.json", game.features)
    print("END", flush=True)


if __name__ == "__main__":
    main()
