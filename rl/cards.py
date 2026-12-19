"""Card games for training, many deals at once, in step: briscola for four (two
teams), tressette for two or four, scopa (two) and scopone (four).

The rules are those of docs/games/cards/rules.js. A card is suit * 10 + rank - 1
(suits: coins, cups, clubs, swords); seat s plays for team s % 2. Every deal of a
game has the same shape (the same number of plays, a trick or a round every
`seats` plays, the stock drawn at the same moments), so a batch of deals moves
together and only who plays, and what, differs from deal to deal.

What a seat sees (observe) is laid out as in docs/games/cards/card-net.js
(features): the two are kept in step, and rl/test_cards.py checks it.
"""
from itertools import combinations

import numpy as np

CARDS = 40
SUIT = np.arange(CARDS) // 10
RANK = np.arange(CARDS) % 10 + 1
_BRISCOLA = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1]
_TRESSETTE = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3]
BRISCOLA_STRENGTH = np.array([_BRISCOLA.index(r) for r in RANK])
TRESSETTE_STRENGTH = np.array([_TRESSETTE.index(r) for r in RANK])
BRISCOLA_POINTS = np.array([[0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4][r] for r in RANK])
TRESSETTE_THIRDS = np.array([[0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][r] for r in RANK])
PRIMIERA = np.array([[0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10][r] for r in RANK])
# How much a scopa capture is worth to the rule that picks among captures: a card,
# a coin, the settebello, the re bello, and the cards the primiera wants.
CAPTURE_WORTH = np.array([1 + 2 * (SUIT[c] == 0) + 10 * (c == 6) + 3 * (c == 9) + {7: 3, 6: 2, 1: 1}.get(RANK[c], 0)
                          for c in range(CARDS)])
SWEEP_WORTH = 20

# The games trained, by name: (kind, seats).
GAMES = {"briscola4": ("briscola", 4), "briscola4m": ("briscola", 4), "tressette2": ("tressette", 2), "tressette4": ("tressette", 4),
         "tressette2d": ("tressette", 2), "tressette4d": ("tressette", 4), "tressette4dc": ("tressette", 4),
         "scopa": ("scopa", 2), "scopone": ("scopone", 4)}


def fishing(kind):
    return kind in ("scopa", "scopone")


def hand_size(kind):
    return 3 if kind in ("briscola", "scopa") else 10


def first_stock(kind, seats):
    """The stock once the cards are dealt (and, in scopa, the table laid)."""
    return CARDS - hand_size(kind) * seats - (4 if kind == "scopa" else 0)


def rich(name):
    """A game trained with a memory of the play: who played each card, who holds the trump card."""
    return name.endswith("m")


def declaring(name):
    """A tressette trained seeing the declarations (accusi): the cards they show are known."""
    return name.startswith("tressette") and "d" in name[len("tressette") + 1:]


def calling(name):
    """Tressette in pairs with calls (parlate.js): whoever leads a trick says what the
    strong bot says, and every seat hears it."""
    return name.startswith("tressette4") and name.endswith("c")


# What a seat hears of another's calls, per suit: whether it spoke of it, whether the
# length it told is exact, the cards of the suit it still holds by what it told (/10),
# and the piece it asked for (three, two, ace).
CALL_FEATURES = 6


def layout(kind, seats, memory=False, calls=False):
    """Where each part of a seat's view goes in the network's input: {name: (start, size)}.
    With memory (briscola): the cards each seat has played in tricks done, from this
    seat round (itself first), and which other seat holds the trump card once drawn."""
    others = seats - 1
    if fishing(kind):
        parts = [("hand", 40), ("table", 40), ("mine", 40), ("theirs", 40), ("scalars", 6)]
    else:
        parts = [("hand", 40), ("table", 40 * others), ("known", 40 * others), ("mine", 40), ("theirs", 40), ("lead", 4),
                 ("trump", 44) if kind == "briscola" else ("voids", 4 * others), ("scalars", 5)]
        if memory:
            parts += [("played", 40 * seats), ("holder", others)]
        if calls:
            parts.append(("calls", 4 * CALL_FEATURES * others))
    out, start = {}, 0
    for name, size in parts:
        out[name] = (start, size)
        start += size
    return out, start


def best_capture(table, card):
    """The capture the rule makes with card on table (a list of cards): of those the
    rules allow (an equal card if there is one, else cards adding up to it), the one
    worth most; on a tie, the one whose sorted cards come first. [] if none."""
    value = RANK[card]
    equal = [other for other in table if RANK[other] == value]
    if equal:
        options = [[other] for other in equal]
    else:
        lower = [other for other in table if RANK[other] < value]
        options = [list(combo) for size in range(2, len(lower) + 1) for combo in combinations(lower, size)
                   if RANK[list(combo)].sum() == value]
    if not options:
        return []
    def key(option):
        worth = CAPTURE_WORTH[option].sum() + (SWEEP_WORTH if len(option) == len(table) else 0)
        return (-worth, sorted(option))
    return sorted(min(options, key=key))


class Deals:
    """A batch of deals of one game. Make it from shuffled decks (shuffle) or from
    given hands, stock and table (traces from the JS rules)."""

    def __init__(self, kind, seats, hands, stock, table, opening, memory=False, declared=False, calls=False):
        n = len(opening)
        self.calls = calls
        self.memory = memory
        self.declared = declared
        rows = np.arange(n)
        self.kind, self.seats, self.n, self.rows = kind, seats, n, rows
        self.fishing = fishing(kind)
        self.hands = np.zeros((n, seats, CARDS), dtype=bool)
        for seat in range(seats):
            for slot in range(hands.shape[2]):
                self.hands[rows, seat, hands[:, seat, slot]] = True
        self.stock = stock.copy()               # drawn from the front
        self.drawn = 0
        self.first_stock = stock.shape[1]
        self.opening = opening.copy()
        self.turn = opening.copy()
        self.plays = 0
        self.total = CARDS - table.shape[1]      # scopa's four table cards are never played
        self.won = np.zeros((n, 2, CARDS), dtype=bool)   # per team
        if self.fishing:
            self.table = np.zeros((n, CARDS), dtype=bool)
            for slot in range(table.shape[1]):
                self.table[rows, table[:, slot]] = True
            self.sweeps = np.zeros((n, 2), dtype=np.int64)
            self.last_capture = np.full(n, -1)
        else:
            self.trump = stock[:, -1].copy() if kind == "briscola" else None
            self.trick = np.full((n, seats), -1)  # this trick's cards in play order
            self.leader = opening.copy()
            self.last_winner = np.full(n, -1)
            # Tressette: the suits each seat has shown it lacks; the cards each drew face up.
            self.voids = np.zeros((n, seats, 4), dtype=bool)
            self.drawn_by = np.zeros((n, seats, CARDS), dtype=bool)
            # With memory: the cards each seat played in tricks done; who drew the trump card.
            self.played_by = np.zeros((n, seats, CARDS), dtype=bool)
            self.holder = np.full(n, -1)
            # Tressette's declarations, made with each seat's first card from the hand as
            # dealt (the rules' "initial"): the napoletane (ace, two and three of a suit)
            # and, for aces, twos and threes, how many of the four the seat holds.
            self.dealt = self.hands.copy()
            self.spoken = np.zeros((n, seats), dtype=bool)
            self.napoletane = np.stack([self.dealt[:, :, [suit * 10, suit * 10 + 1, suit * 10 + 2]].all(2)
                                        for suit in range(4)], 2)
            self.sets = np.stack([self.dealt[:, :, [suit * 10 + rank for suit in range(4)]].sum(2)
                                  for rank in range(3)], 2)
        if calls:
            # Per seat and suit: the cards of the suit it has played, and what its last
            # call there told (spoke, exact, the count it had then plus those played
            # before, the piece asked); the pieces it said it held.
            self.played_suit = np.zeros((n, seats, 4), dtype=np.int64)
            self.spoke = np.zeros((n, seats, 4), dtype=bool)
            self.exact = np.zeros((n, seats, 4), dtype=bool)
            self.base = np.zeros((n, seats, 4), dtype=np.int64)
            self.asked = np.zeros((n, seats, 4, 3), dtype=bool)
            self.told = np.zeros((n, seats, CARDS), dtype=bool)

    @classmethod
    def shuffle(cls, name, n, rng):
        kind, seats = GAMES[name]
        decks = np.argsort(rng.random((n, CARDS)), axis=1)
        if kind == "scopa":
            # The JS rules deal again when three kings or more would lie on the table.
            while True:
                again = (RANK[decks[:, 6:10]] == 10).sum(1) >= 3
                if not again.any():
                    break
                decks[again] = np.argsort(rng.random((again.sum(), CARDS)), axis=1)
        opening = rng.integers(0, seats, n)
        size = hand_size(kind)
        hands = np.zeros((n, seats, size), dtype=np.int64)
        for slot in range(size):
            for offset in range(seats):
                hands[np.arange(n), (opening + offset) % seats, slot] = decks[:, slot * seats + offset]
        rest = decks[:, size * seats:]
        table = rest[:, :4] if kind == "scopa" else rest[:, :0]
        stock = rest[:, 4:] if kind == "scopa" else rest
        if kind == "briscola":
            # The card after the hands is turned up and goes under the stock.
            stock = np.concatenate([stock[:, 1:], stock[:, :1]], axis=1)
        return cls(kind, seats, hands, stock, table, opening, rich(name), declaring(name), calling(name))

    @property
    def over(self):
        return self.plays == self.total

    @property
    def stock_left(self):
        return self.first_stock - self.drawn

    def legal(self):
        """(n, 40) the cards the seat to play may play."""
        hand = self.hands[self.rows, self.turn]
        if self.kind != "tressette" or self.plays % self.seats == 0:
            return hand
        follow = hand & (SUIT == SUIT[self.trick[:, :1]])
        return np.where(follow.any(1, keepdims=True), follow, hand)

    def observe(self, seat=None):
        """(n, features) what the seat to play (or seat) sees."""
        rows, seats = self.rows, self.seats
        seat = self.turn if seat is None else seat
        parts, size = layout(self.kind, seats, self.memory, self.calls)
        x = np.zeros((self.n, size), dtype=np.float32)
        x[:, :40] = self.hands[rows, seat]
        mine, theirs = self.won[rows, seat % 2], self.won[rows, 1 - seat % 2]
        at = lambda name: parts[name][0]
        x[:, at("mine"):at("mine") + 40] = mine
        x[:, at("theirs"):at("theirs") + 40] = theirs
        stock = self.stock_left / max(1, self.first_stock)
        scalars = at("scalars")
        if self.fishing:
            x[:, at("table"):at("table") + 40] = self.table
            x[:, scalars] = stock
            x[:, scalars + 1] = self.sweeps[rows, seat % 2] / 5
            x[:, scalars + 2] = self.sweeps[rows, 1 - seat % 2] / 5
            took = self.last_capture >= 0
            x[:, scalars + 3] = took & (self.last_capture % 2 == seat % 2)
            x[:, scalars + 4] = took & (self.last_capture % 2 != seat % 2)
            x[:, scalars + 5] = self.hands[rows, seat].sum(1) / 10
            return x
        played = self.plays % seats
        for index in range(played):
            relative = (self.leader + index - seat) % seats
            x[rows, at("table") + (relative - 1) * 40 + self.trick[:, index]] = 1
        if played:
            x[rows, at("lead") + SUIT[self.trick[:, 0]]] = 1
        for relative in range(1, seats):
            other = (seat + relative) % seats
            start = at("known") + (relative - 1) * 40
            if self.kind == "tressette":
                known = self.drawn_by[rows, other].copy()
                if self.declared:
                    known |= self.shown(seat, other)
                if self.calls:
                    known |= self.told[rows, other]
                x[:, start:start + 40] = known & self.hands[rows, other]
            elif relative == 2 and not self.stock_left:
                # Briscola for four: with the stock gone, partners show each other their hands.
                x[:, start:start + 40] = self.hands[rows, other]
            if self.kind == "tressette":
                x[:, at("voids") + (relative - 1) * 4:at("voids") + relative * 4] = self.voids[rows, other]
            if self.calls:
                block = at("calls") + (relative - 1) * 4 * CALL_FEATURES
                for suit in range(4):
                    start = block + suit * CALL_FEATURES
                    spoke = self.spoke[rows, other, suit]
                    x[:, start] = spoke
                    x[:, start + 1] = spoke & self.exact[rows, other, suit]
                    x[:, start + 2] = np.where(spoke, np.maximum(self.base[rows, other, suit] - self.played_suit[rows, other, suit], 0), 0) / 10
                    x[:, start + 3:start + 6] = self.asked[rows, other, suit]
        if self.kind == "briscola":
            if self.stock_left:
                x[rows, at("trump") + self.trump] = 1
            x[rows, at("trump") + 40 + SUIT[self.trump]] = 1
            worth, whole = BRISCOLA_POINTS, 120
        else:
            worth, whole = TRESSETTE_THIRDS, 32
        x[:, scalars] = stock
        x[:, scalars + 1] = (mine * worth).sum(1) / whole
        x[:, scalars + 2] = (theirs * worth).sum(1) / whole
        x[:, scalars + 3] = played / (seats - 1)
        x[:, scalars + 4] = self.hands[rows, seat].sum(1) / hand_size(self.kind)
        if self.memory:
            for relative in range(seats):
                other = (seat + relative) % seats
                x[:, at("played") + relative * 40:at("played") + relative * 40 + 40] = self.played_by[rows, other]
            # The trump card, drawn and not yet played, in another hand.
            if self.kind == "briscola":
                held = (self.holder >= 0) & (self.holder != seat) & self.hands[rows, np.maximum(self.holder, 0), self.trump]
                relative = (self.holder - seat) % seats
                x[rows[held], at("holder") + relative[held] - 1] = 1
        return x

    def shown(self, seat, other):
        """(n, 40) the cards other's declarations tell seat it holds (or held), once
        other has played its first card: a napoletana's three; all four of a set of
        four; a set of three's three when seat holds the fourth."""
        rows = self.rows
        out = np.zeros((self.n, CARDS), dtype=bool)
        spoken = self.spoken[rows, other]
        for suit in range(4):
            has = spoken & self.napoletane[rows, other, suit]
            for rank in range(3):
                out[has, suit * 10 + rank] = True
        for rank in range(3):
            cards = [suit * 10 + rank for suit in range(4)]
            count = self.sets[rows, other, rank]
            mine = self.hands[rows, seat][:, cards]
            sure = spoken & ((count == 4) | ((count == 3) & mine.any(1)))
            out[:, cards] |= sure[:, None] & ~mine
        return out

    def play(self, cards):
        """Plays cards[i] for the seat to play in deal i."""
        rows, seat = self.rows, self.turn
        assert self.legal()[rows, cards].all(), "a card the rules do not allow"
        if self.calls:
            if self.plays % self.seats == 0:
                self._speak(seat, cards)
            self.played_suit[rows, seat, SUIT[cards]] += 1
        if not self.fishing:
            self.spoken[rows, seat] = True
        self.hands[rows, seat, cards] = False
        self.turn = (seat + 1) % self.seats
        self.plays += 1
        if self.fishing:
            self._fish(seat, cards)
        else:
            self._trick(cards)

    def _speak(self, seat, cards):
        """What the leader says of the suit it leads (parlate.js, botCall for the strong
        bot), as the others hear it."""
        rows = self.rows
        hand = self.hands[rows, seat]
        suit = SUIT[cards]
        length = (hand & (SUIT[None, :] == suit[:, None])).sum(1)
        three, two, ace = (hand[rows, suit * 10 + offset] for offset in (2, 1, 0))
        king = hand[rows, suit * 10 + 9]
        pieces = three.astype(int) + two + ace
        only = lambda a, b, c: (three == a) & (two == b) & (ace == c)
        # The call chosen, by the bot's order of preference, and what it tells of the length.
        secco = (pieces == 2) & (length == 2)
        conoscere = only(1, 1, 0) & (length == 3)
        single = (pieces == 1) & (length == 3)
        lungo = (only(1, 0, 0) | only(0, 1, 0)) & (length >= 5)
        busso = only(1, 0, 0) & (length == 4)
        ribusso = only(0, 1, 0) & (length == 4)
        venticinque = only(0, 0, 1) & (length >= 4)
        chiedo = (pieces == 2) & ~secco & ~conoscere
        # Left: pezzi (three pieces, or one with one more card), volo (one card), and
        # liscio or lisce (no pieces): each tells the length exactly.
        exact = ~(lungo | busso | ribusso | venticinque | chiedo)
        told = np.select([lungo, busso | venticinque, ribusso], [5, 4, 3], length)
        speaks_length = ~chiedo
        volo = length == 1
        del king, single
        self.spoke[rows, seat, suit] = True
        self.exact[rows, seat, suit] = exact & speaks_length
        self.base[rows, seat, suit] = np.where(speaks_length, told + self.played_suit[rows, seat, suit], 0)
        self.asked[rows, seat, suit] = False
        for index, piece in enumerate((three, two, ace)):
            self.asked[rows[chiedo & ~piece], seat[chiedo & ~piece], suit[chiedo & ~piece], index] = True
        # The pieces it said it held (all of them, unless it said only "volo").
        for offset, piece in ((2, three), (1, two), (0, ace)):
            said = piece & ~volo
            self.told[rows[said], seat[said], suit[said] * 10 + offset] = True

    def _trick(self, cards):
        rows, seats = self.rows, self.seats
        index = (self.plays - 1) % seats
        self.trick[:, index] = cards
        if index < seats - 1:
            return
        trick = self.trick
        lead = SUIT[trick[:, :1]]
        if self.kind == "briscola":
            strength = np.where(SUIT[trick] == SUIT[self.trump][:, None], 20 + BRISCOLA_STRENGTH[trick],
                                np.where(SUIT[trick] == lead, 10 + BRISCOLA_STRENGTH[trick], 0))
        else:
            strength = np.where(SUIT[trick] == lead, 10 + TRESSETTE_STRENGTH[trick], 0)
        winner = (self.leader + strength.argmax(1)) % seats
        for position in range(seats):
            player = (self.leader + position) % seats
            if self.kind == "tressette":
                off = SUIT[trick[:, position]] != lead[:, 0]
                self.voids[rows[off], player[off], lead[off, 0]] = True
            self.won[rows, winner % 2, trick[:, position]] = True
            self.played_by[rows, player, trick[:, position]] = True
        self.trick = np.full((self.n, seats), -1)
        self.turn = self.leader = self.last_winner = winner
        if self.stock_left:
            for offset in range(seats):
                card = self.stock[:, self.drawn + offset]
                drawer = (winner + offset) % seats
                self.hands[rows, drawer, card] = True
                self.drawn_by[rows, drawer, card] = True
            if self.kind == "briscola" and self.drawn + seats == self.first_stock:
                self.holder = (winner + seats - 1) % seats
            self.drawn += seats

    def _fish(self, seat, cards):
        rows = self.rows
        taken = np.zeros((self.n, CARDS), dtype=bool)
        value = RANK[cards]
        equal = self.table & (RANK[None, :] == value[:, None])
        has_equal = equal.any(1)
        # An equal card: the one worth most (the first, on a tie).
        pick = np.where(equal, CAPTURE_WORTH[None, :], -1).argmax(1)
        taken[rows[has_equal], pick[has_equal]] = True
        # Else cards that add up to it: few deals can, worked out one by one.
        lower = (self.table & (RANK[None, :] < value[:, None]))
        can = ~has_equal & ((lower * RANK[None, :]).sum(1) >= value)
        for row in np.flatnonzero(can):
            capture = best_capture(list(np.flatnonzero(self.table[row])), cards[row])
            taken[row, capture] = True
        took = taken.any(1)
        team = seat % 2
        self.table &= ~taken
        self.table[rows[~took], cards[~took]] = True
        self.won[rows[took], team[took]] |= taken[took]
        self.won[rows[took], team[took], cards[took]] = True
        self.last_capture = np.where(took, seat, self.last_capture)
        # A sweep, unless it is the deal's last card.
        swept = took & ~self.table.any(1) & (self.stock_left > 0 or self.hands.any((1, 2)))
        self.sweeps[rows[swept], team[swept]] += 1
        if self.hands.any():
            return
        if self.stock_left:
            for _ in range(3):
                for offset in range(self.seats):
                    self.hands[rows, (self.opening + offset) % self.seats, self.stock[:, self.drawn]] = True
                    self.drawn += 1
        else:
            # The cards left on the table go to whoever took last.
            last = self.last_capture >= 0
            self.won[rows[last], self.last_capture[last] % 2] |= self.table[last]
            self.table[:] = False

    def score(self):
        """(n, 2) each team's points for the deal (scopa with the re bello; tressette
        without declarations)."""
        rows = self.rows
        if self.kind == "briscola":
            return (self.won * BRISCOLA_POINTS).sum(2)
        if self.kind == "tressette":
            last = np.stack([self.last_winner % 2 == team for team in (0, 1)], 1)
            return (self.won * TRESSETTE_THIRDS).sum(2) // 3 + last
        def more(values):
            return np.stack([values[:, 0] > values[:, 1], values[:, 1] > values[:, 0]], 1).astype(np.int64)
        best = np.zeros((self.n, 2, 4), dtype=np.int64)
        for suit in range(4):
            best[:, :, suit] = (self.won[:, :, suit * 10:suit * 10 + 10] * PRIMIERA[suit * 10:suit * 10 + 10]).max(2)
        primiera = np.where((best > 0).all(2), best.sum(2), 0)
        return (more(self.won.sum(2)) + more(self.won[:, :, :10].sum(2)) + self.won[:, :, 6] + more(primiera)
                + self.sweeps + self.won[:, :, 9])

    def reward(self):
        """(n, 2) per team, what training aims at: in briscola winning the deal (and a
        little the margin); in tressette and scopa the margin of points."""
        points = self.score()
        margin = points - points[:, ::-1]
        if self.kind == "briscola":
            return (np.sign(points - 60) + (points - 60) / 240).astype(np.float32)
        return (margin / (11 if self.kind == "tressette" else 6)).astype(np.float32)
