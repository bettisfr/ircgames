"""Traversone by self-play (PPO), deals simulated on the GPU:
python rl/traversone.py --out rl/runs/trav-a [--hidden 256 --depth 3]
python rl/traversone.py --test     (agrees with the site's rules: replays traces of rl/traversone-net.mjs)

Four players each for themselves, ten cards each, the fewest points win. The policy
sees only what a player sees (observe, laid out as in rl/traversone-net.mjs); the
critic, used in training alone, also sees the other hands, which makes its guesses
less noisy. Half the deals are played by four copies of the net, half by two copies
against two of an earlier one.
"""
import argparse
import copy
import json
import subprocess
import time
from pathlib import Path

import torch
from torch import nn

FEATURES = 342   # hand 40, table 3x40, won 4x40, voids 3x4, lead 4, scalars 6
HIDDEN = 120     # the other hands, for the critic
ORDER = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3]
SUIT = torch.arange(40) // 10
POWER = torch.tensor([ORDER.index(c % 10 + 1) for c in range(40)])
THIRDS = torch.tensor([[0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][c % 10 + 1] for c in range(40)])


class Deals:
    def __init__(self, hands, opening):
        """hands: (n, 4, 40) bool; opening: (n,) the seat that leads first."""
        self.d = d = hands.device
        self.n = n = len(hands)
        self.rows = torch.arange(n, device=d)
        self.suit, self.power, self.thirds = SUIT.to(d), POWER.to(d), THIRDS.to(d)
        self.hands = hands.clone()
        self.won = torch.zeros_like(hands)
        self.voids = torch.zeros(n, 4, 4, dtype=torch.bool, device=d)
        self.trick = torch.zeros(n, 4, dtype=torch.long, device=d)   # in play order
        self.leader = opening.clone()
        self.plays = 0

    @classmethod
    def shuffle(cls, n, d):
        decks = torch.rand(n, 40, device=d).argsort(1).view(n, 4, 10)
        hands = torch.zeros(n, 4, 40, dtype=torch.bool, device=d).scatter_(2, decks, True)
        return cls(hands, torch.randint(4, (n,), device=d))

    @property
    def over(self):
        return self.plays == 40

    @property
    def turn(self):
        return (self.leader + self.plays % 4) % 4

    def legal(self):
        hand = self.hands[self.rows, self.turn]
        if self.plays % 4 == 0:
            return hand
        follow = hand & (self.suit[None] == self.suit[self.trick[:, :1]])
        return torch.where(follow.any(1, keepdim=True), follow, hand)

    def observe(self):
        """(n, FEATURES) what the seat to play sees; (n, HIDDEN) the other hands."""
        n, rows, seat, played = self.n, self.rows, self.turn, self.plays % 4
        order = (seat[:, None] + torch.arange(4, device=self.d)) % 4
        hands = self.hands[rows[:, None], order]
        won = self.won[rows[:, None], order]
        table = torch.zeros(n, 3, 40, device=self.d)
        lead = torch.zeros(n, 4, device=self.d)
        for index in range(played):   # card index was played by the seat (played - index) before this one
            table[rows, 3 - (played - index), self.trick[:, index]] = 1
        if played:
            lead[rows, self.suit[self.trick[:, 0]]] = 1
        taken = (won * self.thirds).sum(2) / 32
        voids = self.voids[rows[:, None], order[:, 1:]]
        other = torch.tensor([played / 3, (10 - self.plays // 4) / 10], device=self.d).expand(n, 2)
        x = torch.cat([hands[:, 0].float(), table.flatten(1), won.flatten(1).float(), voids.flatten(1).float(), lead, taken, other], 1)
        return x, hands[:, 1:].flatten(1)

    def play(self, cards):
        rows, seat, index = self.rows, self.turn, self.plays % 4
        self.hands[rows, seat, cards] = False
        self.trick[:, index] = cards
        self.plays += 1
        if index < 3:
            return
        follows = self.suit[self.trick] == self.suit[self.trick[:, :1]]
        # As the site keeps them: who did not follow is noted once the trick is over.
        for place in range(1, 4):
            self.voids[rows, (self.leader + place) % 4, self.suit[self.trick[:, 0]]] |= ~follows[:, place]
        winner = (self.leader + torch.where(follows, self.power[self.trick], -1).argmax(1)) % 4
        self.won[rows[:, None], winner[:, None], self.trick] = True
        self.leader = winner   # leads the next; at the end, who took the last trick

    def score(self):
        """(n, 4) points, the cappotto included."""
        thirds = (self.won * self.thirds).sum(2)
        last = nn.functional.one_hot(self.leader, 4)
        full = (thirds == 32) & (last == 1)
        return torch.where(full.any(1, keepdim=True), torch.where(full, 0, 11), thirds // 3 + last)

    def reward(self):
        """How much less than the others' average each seat took."""
        points = self.score().float()
        return ((points.sum(1, keepdim=True) - points) / 3 - points) / 4


def mlp(inputs, hidden, depth, out):
    layers = []
    for index in range(depth):
        layers += [nn.Linear(inputs if index == 0 else hidden, hidden), nn.ReLU()]
    return nn.Sequential(*layers, nn.Linear(hidden, out))


def pick(net, x, mask, greedy=False):
    logits = net(x).masked_fill(~mask, -1e9)
    if greedy:
        return logits.argmax(1), None
    logp = torch.log_softmax(logits, 1)
    cards = torch.multinomial(logp.exp(), 1).squeeze(1)
    return cards, logp.gather(1, cards[:, None]).squeeze(1)


@torch.no_grad()
def collect(net, critic, old, n, d):
    """The learner's decisions in n deals: in half of them it holds every seat, in half two seats against old."""
    deals = Deals.shuffle(n, d)
    alone = torch.arange(n, device=d) < n // 2
    side = torch.randint(2, (n,), device=d)
    keep = {key: [] for key in ("x", "hidden", "mask", "card", "logp", "value")}
    ours = torch.zeros(n, 4, dtype=torch.bool, device=d)
    value = torch.zeros(n, 4, 11, device=d)
    spots = []
    while not deals.over:
        seat = deals.turn
        x, hidden = deals.observe()
        mask = deals.legal()
        cards, logp = pick(net, x, mask)
        learning = alone | (seat % 2 == side)
        other, _ = pick(old, x[n // 2:], mask[n // 2:])
        cards[n // 2:] = torch.where(learning[n // 2:], cards[n // 2:], other)
        guess = critic(torch.cat([x, hidden.float()], 1)).squeeze(1)
        value[deals.rows, seat, deals.plays // 4] = guess
        for key, item in zip(keep, (x.half(), hidden, mask, cards, logp, guess)):
            keep[key].append(item)
        spots.append((seat, deals.plays // 4, learning))
        deals.play(cards)
    value[:, :, 10] = deals.reward()
    delta = value[:, :, 1:] - value[:, :, :-1]
    adv = torch.zeros_like(delta)
    run = 0
    for k in reversed(range(10)):
        run = delta[:, :, k] + .95 * run
        adv[:, :, k] = run
    keep["adv"] = [adv[deals.rows, seat, k] for seat, k, _ in spots]
    learning = torch.cat([item for _, _, item in spots])
    data = {key: torch.cat(items)[learning] for key, items in keep.items()}
    data["ret"] = data["adv"] + data["value"]
    return data


def update(net, critic, optimizer, data, args, entropy):
    size = len(data["card"])
    adv = (data["adv"] - data["adv"].mean()) / (data["adv"].std() + 1e-8)
    for _ in range(args.epochs):
        order = torch.randperm(size, device=adv.device)
        for start in range(0, size - args.minibatch + 1, args.minibatch):
            idx = order[start:start + args.minibatch]
            x = data["x"][idx].float()
            logp = torch.log_softmax(net(x).masked_fill(~data["mask"][idx], -1e9), 1)
            ratio = (logp.gather(1, data["card"][idx, None]).squeeze(1) - data["logp"][idx]).exp()
            a = adv[idx]
            policy_loss = -torch.min(ratio * a, ratio.clamp(1 - args.clip, 1 + args.clip) * a).mean()
            spread = -(logp.exp() * logp.clamp(min=-50)).sum(1).mean()
            value_loss = (critic(torch.cat([x, data["hidden"][idx].float()], 1)).squeeze(1) - data["ret"][idx]).pow(2).mean()
            optimizer.zero_grad()
            (policy_loss - entropy * spread + .5 * value_loss).backward()
            nn.utils.clip_grad_norm_([*net.parameters(), *critic.parameters()], 1.0)
            optimizer.step()
    return value_loss.item(), spread.item()


@torch.no_grad()
def match(net, other, n, d):
    """Two seats of net (greedy) against two of other (None: random): the share of deals won, points a seat."""
    deals = Deals.shuffle(n, d)
    side = torch.arange(n, device=d) % 2
    while not deals.over:
        mine = deals.turn % 2 == side
        x, _ = deals.observe()
        mask = deals.legal()
        theirs = torch.multinomial(mask.float(), 1).squeeze(1) if other is None else pick(other, x, mask, True)[0]
        deals.play(torch.where(mine, pick(net, x, mask, True)[0], theirs))
    pairs = deals.score().view(n, 2, 2).sum(1)
    ours, others = pairs[deals.rows, side], pairs[deals.rows, 1 - side]
    share = ((ours < others).float() + .5 * (ours == others)).mean().item()
    return f"{100 * share:.1f}% ({ours.float().mean().item() / 2:.2f} v {others.float().mean().item() / 2:.2f})"


def export(net, path, features=FEATURES):
    layers = [{"w": [[round(v, 5) for v in row] for row in layer.weight.tolist()], "b": [round(v, 5) for v in layer.bias.tolist()]}
              for layer in net if isinstance(layer, nn.Linear)]
    path.with_suffix(".tmp").write_text(json.dumps({"features": features, "layers": layers}, separators=(",", ":")))
    path.with_suffix(".tmp").rename(path)


def test():
    here = Path(__file__).parent
    traces = json.loads(subprocess.run(["node", "--no-warnings", here / "traversone-net.mjs", "trace", "400"], capture_output=True, text=True, check=True).stdout)
    n = len(traces)
    hands = torch.zeros(n, 4, 40, dtype=torch.bool)
    for i, trace in enumerate(traces):
        for seat, hand in enumerate(trace["hands"]):
            hands[i, seat, hand] = True
    deals = Deals(hands, torch.tensor([trace["opening"] for trace in traces]))
    while not deals.over:
        step = deals.plays
        x, _ = deals.observe()
        js = torch.zeros(n, FEATURES)
        for i, trace in enumerate(traces):
            assert int(deals.turn[i]) == trace["turns"][step]
            assert deals.legal()[i].nonzero().flatten().tolist() == trace["legal"][step], f"legal {i} {step}"
            for index, value in trace["seen"][step]:
                js[i, index] = value
        assert torch.allclose(js, x, atol=1e-4), f"step {step}: features {sorted(set((js - x).abs().gt(1e-4).nonzero()[:, 1].tolist()))}"
        deals.play(torch.tensor([trace["moves"][step] for trace in traces]))
    assert deals.score().tolist() == [trace["points"] for trace in traces]
    full = Deals(torch.zeros(1, 4, 40, dtype=torch.bool), torch.tensor([2]))
    full.won[0, 2] = True
    assert full.score().tolist() == [[11, 11, 0, 11]]
    print(f"ok: {n} deals of the site's rules replayed, same view, legal cards and points")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--out")
    parser.add_argument("--minutes", type=float, default=140, help="the rate falls to a twentieth over this time, then it ends")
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
    torch.set_float32_matmul_precision("high")   # TF32: quicker on the card, precise enough here
    net = mlp(FEATURES, args.hidden, args.depth, 40).to(d)
    critic = mlp(FEATURES + HIDDEN, 512, 3, 1).to(d)
    optimizer = torch.optim.Adam([*net.parameters(), *critic.parameters()], lr=args.lr)
    pool = [copy.deepcopy(net)]
    print(f"device {d}, {sum(p.numel() for p in net.parameters())} weights", flush=True)
    started, it, done = time.time(), 0, 0
    while done < 1 and it < args.iters:
        it += 1
        done = (time.time() - started) / 60 / args.minutes
        optimizer.param_groups[0]["lr"] = args.lr * max(.05, 1 - done)
        old = pool[torch.randint(len(pool), (1,)).item()]
        data = collect(net, critic, old, args.deals, d)
        value, spread = update(net, critic, optimizer, data, args, args.entropy * max(.1, 1 - done))
        if it % args.every == 0 or done >= 1:
            pool = [*pool, copy.deepcopy(net)][-30:]
            print(f"it {it} {time.time() - started:.0f}s value {value:.3f} entropy {spread:.3f} random {match(net, None, 20000, d)} "
                  f"oldest {match(net, pool[0], 20000, d)}", flush=True)
            torch.save({"net": net.state_dict(), "critic": critic.state_dict(), "optimizer": optimizer.state_dict(), "it": it}, out / "checkpoint.pt")
            export(net, out / "weights.json")
    print("END", flush=True)


if __name__ == "__main__":
    main()
