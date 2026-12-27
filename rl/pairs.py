"""Scopone and tressette in pairs by self-play (PPO), deals simulated on the GPU, as rl/asso.py:
python rl/pairs.py --game scopone --out rl/runs/scopone-a      (or --game tressette)
python rl/pairs.py --test     (agrees with the site's rules: replays traces of rl/pairs-net.mjs)

Four seats, ten cards each, partners across. The policy sees only what a player sees
(rl/pairs-net.mjs lays it out the same), who played each card included; the critic, used
in training alone, also sees the other hands. In scopone a rule picks the capture
(bestCapture in card-net.js); in tressette whoever leads says what the strong bot says
(parlate.js) and the declarations (accusi) of the hands dealt are heard.
"""
import argparse
import copy
import json
import random
import subprocess
import time
from itertools import combinations
from pathlib import Path

import torch

from traversone import export, mlp, pick, update

FEATURES = {"scopone": 359, "tressette": 628}
RANK = torch.arange(40) % 10 + 1
SUIT = torch.arange(40) // 10
PRIMIERA = torch.tensor([[0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10][r] for r in RANK])
WORTH = torch.tensor([1 + 2 * (c < 10) + 10 * (c == 6) + 3 * (c == 9) + {7: 3, 6: 2, 1: 1}.get(c % 10 + 1, 0) for c in range(40)])
# The sets of two or more different ranks that add up to ten at most.
SUMS = [s for size in range(2, 5) for s in combinations(range(1, 10), size) if sum(s) <= 10]
THIRDS = torch.tensor([[0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][r] for r in RANK])
POWER = torch.tensor([[4, 5, 6, 7, 8, 9, 10, 1, 2, 3].index(int(r)) for r in RANK])


class Deals:
    def __init__(self, hands, opening):
        """hands: (n, 4, 40) bool."""
        self.d = d = hands.device
        self.n = n = len(hands)
        self.rows = torch.arange(n, device=d)
        self.hands, self.opening, self.turn = hands.clone(), opening, opening.clone()
        self.won = torch.zeros(n, 2, 40, dtype=torch.bool, device=d)
        self.played = torch.zeros(n, 4, 40, dtype=torch.bool, device=d)
        self.plays = 0
        self.rank, self.suit = RANK.to(d), SUIT.to(d)
        self.start()

    @classmethod
    def shuffle(cls, n, d):
        owner = torch.arange(40, device=d) // 10
        hands = torch.zeros(n, 4, 40, dtype=torch.bool, device=d)
        hands[torch.arange(n, device=d)[:, None], owner[None], torch.rand(n, 40, device=d).argsort(1)] = True
        return cls(hands, torch.randint(4, (n,), device=d))

    @property
    def over(self):
        return self.plays == 40

    def seats(self):
        return (self.turn[:, None] + torch.arange(4, device=self.d)) % 4

    def common(self, order):
        """Hand, the piles of its side and of the other, who played what; the other hands apart."""
        side, r = self.turn % 2, self.rows
        hands = self.hands[r[:, None], order]
        x = torch.cat([hands[:, 0], self.won[r, side], self.won[r, 1 - side], self.played[r[:, None], order].flatten(1)], 1).float()
        return x, hands[:, 1:].flatten(1)

    def left(self):
        x = torch.zeros(self.n, 10, device=self.d)
        x[:, 9 - self.plays // 4] = 1
        return x


class Scopone(Deals):
    def start(self):
        d = self.d
        self.table = torch.zeros(self.n, 40, dtype=torch.bool, device=d)
        self.sweeps = torch.zeros(self.n, 2, device=d)
        self.last = torch.full((self.n,), -1, device=d)
        self.primiera, self.worth = PRIMIERA.to(d), WORTH.to(d)
        self.sums = torch.zeros(len(SUMS), 10, dtype=torch.bool, device=d)
        for i, ranks in enumerate(SUMS):
            self.sums[i, [r - 1 for r in ranks]] = True
        self.sum_of = torch.tensor([sum(s) for s in SUMS], device=d)
        self.size_of = torch.tensor([len(s) for s in SUMS], device=d)
        self.bit = 2 ** (39 - torch.arange(40, device=d))

    def legal(self):
        return self.hands[self.rows, self.turn]

    def observe(self):
        order = self.seats()
        base, hidden = self.common(order)
        r, side = self.rows, self.turn % 2
        known = self.hands[r, self.turn] | self.table | self.won.any(1)
        unseen = (~known).view(self.n, 4, 10).sum(1) / 4
        total = (self.table * self.rank).sum(1)
        sums = torch.zeros(self.n, 11, device=self.d)
        sums[r, torch.where(total <= 10, total, 0)] = 1
        scalars = torch.stack([self.sweeps[r, side] / 5, self.sweeps[r, 1 - side] / 5, ((self.last >= 0) & (self.last % 2 == side)).float(),
                               ((self.last >= 0) & (self.last % 2 != side)).float(), self.table.sum(1) / 10], 1)
        opener = torch.zeros(self.n, 4, device=self.d)
        opener[r, (self.opening - self.turn) % 4] = 1
        return torch.cat([base, self.table.float(), unseen, sums[:, 1:], scalars, self.left(), opener], 1), hidden

    def play(self, cards):
        r, seat = self.rows, self.turn
        side, value = seat % 2, self.rank[cards]
        self.hands[r, seat, cards] = False
        self.played[r, seat, cards] = True
        self.plays += 1
        # No two cards of a rank ever lie on scopone's table: it starts empty, and a card takes its equal.
        equal = self.table & (self.rank[None] == value[:, None])
        grid = self.table.view(self.n, 4, 10)
        there = grid.any(1)
        card = grid.float().argmax(1) * 10 + torch.arange(10, device=self.d)
        can = (self.sums[None] & ~there[:, None]).any(2).logical_not() & (self.sum_of[None] == value[:, None])
        sums = self.sums.double().T     # the card multiplies no whole numbers; these stay exact
        worth = torch.where(there, self.worth[card], 0).double() @ sums + 20 * (self.size_of[None] == there.sum(1, keepdim=True))
        # On a tie, the capture whose sorted cards come first: it holds the lowest card the two do not share.
        bits = torch.where(there, self.bit[card], 0).double() @ sums
        best = torch.where(can, worth * 2 ** 40 + bits, -1).argmax(1)
        added = can.any(1) & ~equal.any(1)
        taken = equal | (self.table & self.sums[best][:, self.rank - 1] & added[:, None])
        took = taken.any(1)
        self.table &= ~taken
        self.table[r, cards] |= ~took
        self.won[r, side] |= taken
        self.won[r, side, cards] |= took
        self.last = torch.where(took, seat, self.last)
        if self.plays < 40:
            self.sweeps[r, side] += (took & ~self.table.any(1)).float()
        else:
            self.won[r, self.last.clamp(min=0) % 2] |= self.table
            self.table[:] = False
        self.turn = (seat + 1) % 4

    def score(self):
        more = lambda v: torch.stack([v[:, 0] > v[:, 1], v[:, 1] > v[:, 0]], 1).float()
        best = (self.won * self.primiera).view(self.n, 2, 4, 10).max(3).values
        prime = torch.where((best > 0).all(2), best.sum(2), 0)
        return (more(self.won.sum(2)) + more(self.won[:, :, :10].sum(2)) + self.won[:, :, 6].float() + more(prime)
                + self.sweeps + self.won[:, :, 9].float())


class Tressette(Deals):
    def start(self):
        n, d = self.n, self.d
        self.thirds, self.power = THIRDS.to(d), POWER.to(d)
        self.trick = torch.full((n, 4), -1, device=d)
        self.leader = self.opening.clone()
        self.voids = torch.zeros(n, 4, 4, dtype=torch.bool, device=d)
        self.spoken = torch.zeros(n, 4, dtype=torch.bool, device=d)
        pieces = self.hands.view(n, 4, 4, 10)[..., :3]      # seat, suit, ace two three
        self.napoletane = pieces.all(3)
        self.sets = pieces.sum(2)                           # seat, rank
        flags = lambda *size: torch.zeros(n, 4, 4, *size, dtype=torch.bool, device=d)
        self.spoke, self.exact, self.asked, self.told = flags(), flags(), flags(3), flags(10)
        self.base = torch.zeros(n, 4, 4, dtype=torch.long, device=d)
        self.winner = None

    def legal(self):
        hand = self.hands[self.rows, self.turn]
        if self.plays % 4 == 0:
            return hand
        follow = hand & (self.suit[None] == self.suit[self.trick[:, 0]][:, None])
        return torch.where(follow.any(1, keepdim=True), follow, hand)

    def winning(self):
        """The place in the trick of the card winning it so far, by the cards laid."""
        laid = self.trick[:, :(self.plays - 1) % 4 + 1]
        follows = self.suit[laid] == self.suit[laid[:, :1]]
        return torch.where(follows, 10 + self.power[laid], 0).argmax(1)

    def observe(self):
        order = self.seats()
        base, hidden = self.common(order)
        n, d, r, side = self.n, self.d, self.rows, self.turn % 2
        others, at = order[:, 1:], self.plays % 4
        table, lead = torch.zeros(n, 3, 40, device=d), torch.zeros(n, 4, device=d)
        ahead, place = torch.zeros(n, 4, device=d), torch.zeros(n, 4, device=d)
        place[:, at] = 1
        for i in range(at):
            table[r, (self.leader + i - self.turn) % 4 - 1, self.trick[:, i]] = 1
        if at:
            lead[r, self.suit[self.trick[:, 0]]] = 1
            ahead[r, (self.leader + self.winning() - self.turn) % 4 - 1] = 1
            ahead[:, 3] = self.thirds[self.trick[:, :at]].sum(1) / 6
        rows = r[:, None]
        # The cards the declarations and the calls told, still in hand.
        mine = self.hands[r, self.turn].view(n, 1, 4, 10)[..., :3]
        spoken = self.spoken[rows, others]
        count = self.sets[rows, others]
        sure = (count == 4) | ((count == 3) & mine.any(2))
        shown = self.napoletane[rows, others][..., None] | (sure[:, :, None] & ~mine)
        known = self.told[rows, others].clone()
        known[..., :3] |= shown & spoken[:, :, None, None]
        known = known.view(n, 3, 40) & self.hands[rows, others]
        spoke = self.spoke[rows, others]
        by_suit = self.played.view(n, 4, 4, 10).sum(3)
        holds = ((self.base - by_suit)[rows, others].clamp(min=0) * spoke) / 10
        calls = torch.cat([spoke[..., None].float(), (spoke & self.exact[rows, others])[..., None].float(), holds[..., None],
                           self.asked[rows, others].float()], 3)
        worth = (self.won * self.thirds).sum(2) / 32
        return torch.cat([base, table.flatten(1), known.flatten(1).float(), lead, self.voids[rows, others].flatten(1).float(), calls.flatten(1),
                          worth[r, side][:, None], worth[r, 1 - side][:, None], self.left(), place, ahead], 1), hidden

    def speak(self, seat, cards):
        """What the leader says of the suit it leads, as the strong bot does (botCall in parlate.js)."""
        r, suit = self.rows, self.suit[cards]
        held = self.hands[r, seat].view(self.n, 4, 10)[r, suit]
        length = held.sum(1)
        ace, two, three = held[:, 0], held[:, 1], held[:, 2]
        pieces = held[:, :3].sum(1)
        only3, only2, only1 = (pieces == 1) & three, (pieces == 1) & two, (pieces == 1) & ace
        chiedo = (pieces == 2) & (length > 2) & ~(two & three & (length == 3))
        lungo = (only3 | only2) & (length >= 5)
        busso, ribusso, asso = only3 & (length == 4), only2 & (length == 4), only1 & (length >= 4)
        told = torch.where(lungo, 5, torch.where(busso | asso, 4, torch.where(ribusso, 3, length)))
        before = self.played[r, seat].view(self.n, 4, 10)[r, suit].sum(1)
        self.spoke[r, seat, suit] = True
        self.exact[r, seat, suit] = ~(lungo | busso | ribusso | asso | chiedo)
        self.base[r, seat, suit] = torch.where(chiedo, 0, told + before)
        self.asked[r, seat, suit] = chiedo[:, None] & ~torch.stack([three, two, ace], 1)
        self.told[r, seat, suit, :3] |= held[:, :3] & (length > 1)[:, None]

    def play(self, cards):
        r, seat, at = self.rows, self.turn, self.plays % 4
        if at == 0:
            self.speak(seat, cards)
        self.hands[r, seat, cards] = False
        self.played[r, seat, cards] = True
        self.spoken[r, seat] = True
        self.trick[:, at] = cards
        self.plays += 1
        self.turn = (seat + 1) % 4
        if at == 3:
            winner = (self.leader + self.winning()) % 4
            self.won[r[:, None], (winner % 2)[:, None], self.trick] = True
            lead = self.suit[self.trick[:, 0]]
            for i in range(1, 4):   # who had none of the suit led, told once the trick is over, as on the site
                self.voids[r, (self.leader + i) % 4, lead] |= self.suit[self.trick[:, i]] != lead
            self.turn = self.leader = self.winner = winner

    def score(self):
        last = torch.stack([self.winner % 2 == 0, self.winner % 2 == 1], 1).float()
        return ((self.won * self.thirds).sum(2) // 3).float() + last


GAMES = {"scopone": Scopone, "tressette": Tressette}


def reward(deals):
    """Winning the deal, and by how much: (n, 2)."""
    points = deals.score()
    gap = points - points.flip(1)
    return .5 * gap.sign() + gap / (8 if isinstance(deals, Scopone) else 11)


@torch.no_grad()
def collect(game, net, critic, old, n, d):
    deals = game.shuffle(n, d)
    alone = torch.arange(n, device=d) < n // 2
    ours = torch.randint(2, (n,), device=d)
    keep = {key: [] for key in ("x", "hidden", "mask", "card", "logp", "value")}
    value = torch.zeros(n, 4, 11, device=d)
    spots = []
    while not deals.over:
        seat, k = deals.turn, deals.plays // 4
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
        spots.append((seat, k, learning & (mask.sum(1) > 1)))   # a forced card teaches nothing
        deals.play(cards)
    value[:, :, 10] = reward(deals)[:, torch.arange(4, device=d) % 2]
    delta = value[:, :, 1:] - value[:, :, :-1]
    adv, run = torch.zeros_like(delta), 0
    for k in reversed(range(10)):
        run = delta[:, :, k] + .95 * run
        adv[:, :, k] = run
    keep["adv"] = [adv[deals.rows, seat, k] for seat, k, _ in spots]
    learning = torch.cat([item for _, _, item in spots])
    data = {key: torch.cat(items)[learning] for key, items in keep.items()}
    data["ret"] = data["adv"] + data["value"]
    return data


@torch.no_grad()
def match(game, net, other, n, d):
    """The share of deals net wins (greedy) against other (None: random), and the points of each."""
    deals = game.shuffle(n, d)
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
    for name, game in GAMES.items():
        traces = json.loads(subprocess.run(["node", "--no-warnings", here / "pairs-net.mjs", "trace", name, "500"],
                                           capture_output=True, text=True, check=True).stdout)
        n = len(traces)
        hands = torch.zeros(n, 4, 40, dtype=torch.bool)
        for i, t in enumerate(traces):
            for seat, hand in enumerate(t["hands"]):
                hands[i, seat, hand] = True
        deals = game(hands, torch.tensor([t["opening"] for t in traces]))
        while not deals.over:
            step = deals.plays
            x, _ = deals.observe()
            assert x.shape[1] == FEATURES[name], x.shape
            js, legal = torch.zeros(n, FEATURES[name]), deals.legal()
            for i, t in enumerate(traces):
                assert int(deals.turn[i]) == t["turns"][step], f"{name} {step}: turn"
                assert legal[i].nonzero().flatten().tolist() == t["legal"][step], f"{name} {step}: legal"
                for index, value in t["seen"][step]:
                    js[i, index] = value
            off = (js - x).abs().gt(1e-4).nonzero()
            assert not len(off), f"{name}, step {step}: features {sorted(set(off[:, 1].tolist()))[:40]}"
            deals.play(torch.tensor([t["moves"][step] for t in traces]))
        assert deals.score().tolist() == [t["points"] for t in traces], f"{name}: points"
        print(f"ok {name}: {n} deals of the site's rules replayed, same view, cards allowed and points", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--game", choices=list(GAMES))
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
    game, features, out = GAMES[args.game], FEATURES[args.game], Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    d = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(args.seed)
    random.seed(args.seed)
    torch.set_float32_matmul_precision("high")
    net = mlp(features, args.hidden, args.depth, 40).to(d)
    critic = mlp(features + 120, 512, 3, 1).to(d)
    optimizer = torch.optim.Adam([*net.parameters(), *critic.parameters()], lr=args.lr)
    if args.init:
        saved = torch.load(args.init, map_location=d)
        net.load_state_dict(saved["net"])
        critic.load_state_dict(saved["critic"])
    pool = [copy.deepcopy(net)]
    print(f"{args.game}, device {d}, {sum(p.numel() for p in net.parameters())} weights", flush=True)
    started, it, done = time.time(), 0, 0
    while done < 1 and it < args.iters:
        it += 1
        done = (time.time() - started) / 60 / args.minutes
        optimizer.param_groups[0]["lr"] = args.lr * max(.05, 1 - done)
        data = collect(game, net, critic, random.choice(pool), args.deals, d)
        value, spread = update(net, critic, optimizer, data, args, args.entropy * max(.1, 1 - done))
        if it % args.every == 0 or done >= 1:
            oldest = pool[len(pool) // 2]
            print(f"it {it} {time.time() - started:.0f}s value {value:.3f} entropy {spread:.3f} random {match(game, net, None, 20000, d)} "
                  f"middle {match(game, net, oldest, 20000, d)}", flush=True)
            pool.append(copy.deepcopy(net))
            if len(pool) > 40:   # copies of every age, more of the recent ones
                pool.pop(random.randrange(len(pool) - 10))
            torch.save({"net": net.state_dict(), "critic": critic.state_dict(), "it": it}, out / "checkpoint.tmp")
            (out / "checkpoint.tmp").rename(out / "checkpoint.pt")
            export(net, out / "weights.json", features)
    print("END", flush=True)


if __name__ == "__main__":
    main()
