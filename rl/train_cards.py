"""Card games by self-play (PPO), as two-player briscola is trained (rl/train_briscola.py):
python rl/train_cards.py --game scopone --out runs/scopone

Games: briscola4, tressette2, tressette4, scopa, scopone (rl/cards.py). A small
network sees what a player sees and gives a preference for each card and a guess of
the deal's outcome for its team. It plays thousands of deals at once against itself,
or one team of it against an earlier copy of itself, and learns from how they end.
Every so often it is weighed against random play and against its earlier copies,
and its weights are written as JSON for the site.
"""
import argparse
import base64
import copy
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

from cards import CARDS, GAMES, Deals, calling, layout, rich


GAME = None


class Net(nn.Module):
    def __init__(self, hidden, depth, features):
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
    """n deals: the learner in every seat (opponent None) or for one team per deal.
    Returns the learner's decisions, one per round per learning seat."""
    deals = Deals.shuffle(GAME, n, rng)
    seats = deals.seats
    learner = rng.integers(0, 2, n)
    store = {key: [] for key in ("x", "mask", "card", "logp", "value", "seat", "learning")}
    while not deals.over:
        seat = deals.turn.copy()
        x, mask, cards, logp, value = act(net, deals, device)
        learning = np.ones(n, dtype=bool) if opponent is None else seat % 2 == learner
        if opponent is not None and not learning.all():
            _, _, other, _, _ = act(opponent, deals, device)
            cards = torch.where(torch.from_numpy(learning).to(device), cards, other)
        for key, value_ in zip(store, (x, mask, cards, logp, value, seat, learning)):
            store[key].append(value_)
        deals.play(cards.cpu().numpy())
    reward = deals.reward()  # (n, 2) per team
    # Every `seats` plays each seat plays once (a trick, or a round of scopa). Lay the
    # decisions out per seat and round: (n, rounds).
    stacked = {key: torch.stack(store[key]) for key in ("x", "mask", "card", "logp", "value")}  # (plays, n, ...)
    played = np.stack(store["seat"])
    learning = np.stack(store["learning"])
    rounds = len(played) // seats
    out = {key: [] for key in ("x", "mask", "card", "logp", "adv", "ret")}
    rows = np.arange(n)
    for seat in range(seats):
        pick = np.stack([k * seats + (played[k * seats:(k + 1) * seats] == seat).argmax(0) for k in range(rounds)], 1)
        steps = torch.from_numpy(pick).to(device)
        cols = torch.from_numpy(rows).to(device)[:, None]
        take = lambda key: stacked[key][steps, cols]
        values = take("value")
        final = torch.from_numpy(reward[:, seat % 2]).to(device)
        # GAE with no discount: the reward comes at the end.
        delta = torch.cat([values[:, 1:], final[:, None]], 1) - values
        adv = torch.zeros_like(values)
        run = torch.zeros(n, device=device)
        for k in reversed(range(rounds)):
            run = delta[:, k] + 0.95 * run
            adv[:, k] = run
        keep = torch.from_numpy(learning[pick, rows[:, None]]).to(device)
        for key, value_ in (("x", take("x")), ("mask", take("mask")), ("card", take("card")), ("logp", take("logp")),
                            ("adv", adv), ("ret", adv + values)):
            out[key].append(value_[keep])
    return {key: torch.cat(value_) for key, value_ in out.items()}, deals.score()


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
    """Greedy net for one team against opponent (None: random) for the other, n deals,
    half from each side. Returns wins, ties, losses and the mean point margin."""
    deals = Deals.shuffle(GAME, n, rng)
    mine = np.arange(n) % 2
    while not deals.over:
        _, _, cards, _, _ = act(net, deals, device, greedy=True)
        cards = cards.cpu().numpy()
        theirs = deals.turn % 2 != mine
        if opponent is None:
            legal = deals.legal()
            noise = rng.random(legal.shape) * legal
            cards = np.where(theirs, noise.argmax(1), cards)
        else:
            _, _, other, _, _ = act(opponent, deals, device, greedy=True)
            cards = np.where(theirs, other.cpu().numpy(), cards)
        deals.play(cards)
    points = deals.score()
    margin = points[np.arange(n), mine] - points[np.arange(n), 1 - mine]
    return int((margin > 0).sum()), int((margin == 0).sum()), int((margin < 0).sum()), float(margin.mean())


def export(net, path):
    layers = [*net.body[::2], net.policy, net.value]
    data = {"features": net.features, "layers": [{"w": np.round(layer.weight.detach().cpu().numpy(), 5).tolist(),
                                              "b": np.round(layer.bias.detach().cpu().numpy(), 5).tolist()} for layer in layers]}
    path.write_text(json.dumps(data, separators=(",", ":")))


@torch.no_grad()
def load_json(net, path):
    """Weights exported by export(); a first layer with fewer inputs fills the first columns."""
    data = json.loads(path.read_text())
    layers = [*net.body[::2], net.policy, net.value]
    assert len(layers) == len(data["layers"]), "another shape of net"
    for layer, saved in zip(layers, data["layers"]):
        if isinstance(saved["w"], str):
            # Packed for the site (rl/pack.py): signed bytes, one scale per row.
            q = np.frombuffer(base64.b64decode(saved["w"]), dtype=np.int8).reshape(saved["rows"], saved["cols"])
            weight = torch.tensor(q * np.array(saved["scale"], dtype=np.float32)[:, None])
        else:
            weight = torch.tensor(saved["w"], dtype=torch.float32)
        layer.weight.zero_()
        layer.weight[:, :weight.shape[1]] = weight.to(layer.weight.device)
        layer.bias.copy_(torch.tensor(saved["b"], dtype=torch.float32))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--game", required=True, choices=list(GAMES))
    parser.add_argument("--out", required=True)
    parser.add_argument("--iters", type=int, default=2000)
    parser.add_argument("--deals", type=int, default=4096)
    parser.add_argument("--hidden", type=int, default=256)
    parser.add_argument("--depth", type=int, default=2)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--minibatch", type=int, default=8192)
    parser.add_argument("--clip", type=float, default=0.2)
    parser.add_argument("--entropy", type=float, default=0.01)
    parser.add_argument("--every", type=int, default=50)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--start", type=int, default=1, help="with --resume and no checkpoint: the iteration to count from")
    parser.add_argument("--resume", action="store_true", help="go on from the last checkpoint in --out")
    parser.add_argument("--init", help="start from these weights (JSON, as exported): a net that sees less (tressette4d for"
                        " tressette4dc) gives its weights to the inputs it had, the new inputs starting at zero")
    args = parser.parse_args()
    global GAME
    GAME = args.game
    features = layout(*GAMES[GAME], rich(GAME), calling(GAME))[1]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    net = Net(args.hidden, args.depth, features).to(device)
    if args.init:
        load_json(net, Path(args.init))
        print(f"weights from {args.init}", flush=True)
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
