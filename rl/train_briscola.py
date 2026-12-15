"""Two-player briscola by self-play (PPO): python rl/train_briscola.py --out runs/briscola

A small network sees what a player sees (rl/briscola.py, observe) and gives a
preference for each card and a guess of the deal's outcome. It plays thousands of
deals at once against itself, or against an earlier copy of itself, and learns
from how they end. Every so often it is weighed against random play and against
its earlier copies, and its weights are written as JSON for the site.
"""
import argparse
import copy
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

from briscola import CARDS, FEATURES, MEMORY_FEATURES, Deals


MEMORY = False


class Net(nn.Module):
    def __init__(self, hidden, depth=2, features=FEATURES):
        super().__init__()
        layers = []
        for index in range(depth):
            layers += [nn.Linear(features if index == 0 else hidden, hidden), nn.ReLU()]
        self.body = nn.Sequential(*layers)
        self.features = features
        self.policy = nn.Linear(hidden, CARDS)
        self.value = nn.Linear(hidden, 1)

    def forward(self, x, mask):
        h = self.body(x)
        logits = self.policy(h).masked_fill(~mask, -1e9)
        return logits, self.value(h).squeeze(-1)


def outcome(points):
    """Per seat: +1 for more than 60, -1 for less, 0 for 60 each, and a little for the margin."""
    side = np.sign(points - 60).astype(np.float32)
    return side + (points - 60) / 240


@torch.no_grad()
def act(net, deals, device, greedy=False):
    x = torch.from_numpy(deals.observe()).to(device)
    mask = torch.from_numpy(deals.legal()).to(device)
    logits, value = net(x, mask)
    if greedy:
        cards = logits.argmax(-1)
    else:
        cards = torch.distributions.Categorical(logits=logits).sample()
    logp = torch.log_softmax(logits, -1).gather(1, cards[:, None]).squeeze(1)
    return x, mask, cards, logp, value


def collect(net, opponent, n, device, rng):
    """n deals: the learner in every seat (opponent None) or in one seat per deal.
    Returns the learner's decisions, one per trick per learning seat."""
    deals = Deals.shuffle(n, rng, MEMORY)
    learner = rng.integers(0, 2, n)
    store = {key: [] for key in ("x", "mask", "card", "logp", "value", "seat", "learning")}
    while not deals.over:
        seat = deals.turn.copy()
        x, mask, cards, logp, value = act(net, deals, device)
        learning = np.ones(n, dtype=bool) if opponent is None else seat == learner
        if opponent is not None and not learning.all():
            _, _, other, _, _ = act(opponent, deals, device)
            cards = torch.where(torch.from_numpy(learning).to(device), cards, other)
        for key, value_ in zip(store, (x, mask, cards, logp, value, seat, learning)):
            store[key].append(value_)
        deals.play(cards.cpu().numpy())
    reward = outcome(deals.points)  # (n, 2)
    # Steps 2k and 2k+1 are trick k; each seat plays once in each. Lay the decisions
    # out per seat and trick: (n, 20).
    stacked = {key: torch.stack(store[key]) for key in ("x", "mask", "card", "logp", "value")}  # (40, n, ...)
    seats = np.stack(store["seat"])
    learning = np.stack(store["learning"])
    out = {key: [] for key in ("x", "mask", "card", "logp", "adv", "ret")}
    rows = np.arange(n)
    for seat in range(2):
        pick = np.stack([np.where(seats[2 * k] == seat, 2 * k, 2 * k + 1) for k in range(20)], 1)  # (n, 20)
        steps = torch.from_numpy(pick).to(device)
        cols = torch.from_numpy(rows).to(device)[:, None]
        take = lambda key: stacked[key][steps, cols]
        values = take("value")
        final = torch.from_numpy(reward[:, seat]).to(device)
        # GAE with no discount: the reward comes at the end.
        delta = torch.cat([values[:, 1:], final[:, None]], 1) - values
        adv = torch.zeros_like(values)
        run = torch.zeros(n, device=device)
        for k in reversed(range(20)):
            run = delta[:, k] + 0.95 * run
            adv[:, k] = run
        keep = torch.from_numpy(learning[pick, rows[:, None]]).to(device)
        for key, value_ in (("x", take("x")), ("mask", take("mask")), ("card", take("card")), ("logp", take("logp")),
                            ("adv", adv), ("ret", adv + values)):
            out[key].append(value_[keep])
    return {key: torch.cat(value_) for key, value_ in out.items()}, deals.points


def update(net, optimizer, data, args):
    size = len(data["card"])
    adv = data["adv"]
    adv = (adv - adv.mean()) / (adv.std() + 1e-8)
    for _ in range(args.epochs):
        order = torch.randperm(size, device=adv.device)
        for start in range(0, size, args.minibatch):
            idx = order[start:start + args.minibatch]
            logits, value = net(data["x"][idx], data["mask"][idx])
            dist = torch.distributions.Categorical(logits=logits)
            ratio = torch.exp(dist.log_prob(data["card"][idx]) - data["logp"][idx])
            a = adv[idx]
            policy_loss = -torch.min(ratio * a, ratio.clamp(1 - args.clip, 1 + args.clip) * a).mean()
            value_loss = (value - data["ret"][idx]).pow(2).mean()
            loss = policy_loss + 0.5 * value_loss - args.entropy * dist.entropy().mean()
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            optimizer.step()
    return policy_loss.item(), value_loss.item()


@torch.no_grad()
def match(net, opponent, n, device, rng):
    """Greedy net against opponent (None: random), n deals, half from each seat.
    Returns wins, ties, losses and the mean point margin."""
    deals = Deals.shuffle(n, rng, MEMORY)
    mine = np.arange(n) % 2
    while not deals.over:
        _, _, cards, _, _ = act(net, deals, device, greedy=True)
        cards = cards.cpu().numpy()
        theirs = deals.turn != mine
        if opponent is None:
            legal = deals.legal()
            noise = rng.random(legal.shape) * legal
            cards = np.where(theirs, noise.argmax(1), cards)
        else:
            _, _, other, _, _ = act(opponent, deals, device, greedy=True)
            cards = np.where(theirs, other.cpu().numpy(), cards)
        deals.play(cards)
    points = deals.points[np.arange(n), mine]
    return int((points > 60).sum()), int((points == 60).sum()), int((points < 60).sum()), float((points - 60).mean() * 2)


def export(net, path):
    layers = [*net.body[::2], net.policy, net.value]
    data = {"features": net.features, "layers": [{"w": np.round(layer.weight.detach().cpu().numpy(), 5).tolist(),
                                              "b": np.round(layer.bias.detach().cpu().numpy(), 5).tolist()} for layer in layers]}
    path.write_text(json.dumps(data, separators=(",", ":")))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="runs/briscola")
    parser.add_argument("--iters", type=int, default=2000)
    parser.add_argument("--deals", type=int, default=4096)
    parser.add_argument("--hidden", type=int, default=256)
    parser.add_argument("--depth", type=int, default=2)
    parser.add_argument("--memory", action="store_true", help="also see how the other player has played")
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--minibatch", type=int, default=8192)
    parser.add_argument("--clip", type=float, default=0.2)
    parser.add_argument("--entropy", type=float, default=0.01)
    parser.add_argument("--every", type=int, default=50)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--start", type=int, default=1, help="with --resume and no checkpoint: the iteration to count from")
    parser.add_argument("--resume", action="store_true", help="go on from the last checkpoint in --out")
    args = parser.parse_args()
    global MEMORY
    MEMORY = args.memory
    features = MEMORY_FEATURES if MEMORY else FEATURES
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    net = Net(args.hidden, args.depth, features).to(device)
    optimizer = torch.optim.Adam(net.parameters(), lr=args.lr)
    pool = [copy.deepcopy(net).eval()]
    first = 1
    if args.resume:
        saved = torch.load(out / "checkpoint.pt", map_location=device) if (out / "checkpoint.pt").exists() else None
        if saved:
            net.load_state_dict(saved["net"])
            optimizer.load_state_dict(saved["optimizer"])
            pool = []
            for state in saved["pool"]:
                old = Net(args.hidden, args.depth, features).to(device)
                old.load_state_dict(state)
                pool.append(old.eval())
            first = saved["iteration"] + 1
        else:
            # A run from before checkpoints: the weights alone.
            net.load_state_dict(torch.load(out / "net.pt", map_location=device))
            pool = [copy.deepcopy(net).eval()]
            first = args.start
        print(f"resumed at iteration {first}", flush=True)
    print(f"device {device}, {sum(p.numel() for p in net.parameters())} weights", flush=True)
    started = time.time()
    for it in range(first, args.iters + 1):
        # Half the time against itself, half against an earlier copy, so it does not
        # learn to beat only its own latest habits.
        opponent = None if rng.random() < .5 else pool[rng.integers(len(pool))]
        data, _ = collect(net, opponent, args.deals, device, rng)
        policy_loss, value_loss = update(net, optimizer, data, args)
        if it % args.every == 0:
            pool.append(copy.deepcopy(net).eval())
            pool = pool[-20:]
            random_score = match(net, None, 4000, device, rng)
            old_score = match(net, pool[0], 4000, device, rng)
            print(f"it {it} {time.time() - started:.0f}s policy {policy_loss:.3f} value {value_loss:.3f} "
                  f"vs random {random_score} vs oldest {old_score}", flush=True)
            torch.save(net.state_dict(), out / "net.pt")
            torch.save({"net": net.state_dict(), "optimizer": optimizer.state_dict(),
                        "pool": [old.state_dict() for old in pool], "iteration": it}, out / "checkpoint.pt")
            export(net, out / f"weights-{it}.json") if it % 1000 == 0 else None
            export(net, out / "weights.json")


if __name__ == "__main__":
    main()
