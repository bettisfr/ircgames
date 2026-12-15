"""Two-player briscola for training: many deals at once, in step.

The rules are those of docs/games/cards/rules.js. A card is suit * 10 + rank - 1
(suits: coins, cups, clubs, swords). Three cards each, the trump card face up as
the last card of the stock; the winner of a trick draws first. Every deal has
the same shape (40 plays, a trick every two), so a batch of deals moves together
and only who plays differs from deal to deal.
"""
import numpy as np

SEATS = 2
CARDS = 40
# Strength of a rank within its suit (ace the strongest) and its points.
ORDER = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1]
STRENGTH = np.array([ORDER.index(card % 10 + 1) for card in range(CARDS)])
POINTS = np.array([[0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4][card % 10 + 1] for card in range(CARDS)])
SUIT = np.arange(CARDS) // 10

# What a seat sees, as the network's input. Kept in step with the JS encoding.
FEATURES = 40 * 5 + 4 + 5
# With memory, also how the other player has played: the cards it led, those it
# answered with and took the trick, those it answered with and lost; how often it let
# a load (an ace or a three, not trumps) go, and how often it took a plain card with a
# trump.
MEMORY_FEATURES = FEATURES + 40 * 3 + 2


class Deals:
    """A batch of deals. Make it from shuffled decks (shuffle) or from given hands and
    stock (traces from the JS rules)."""

    def __init__(self, hands, stock, opening, memory=False):
        n = len(stock)
        self.memory = memory
        # Per seat: cards led, cards answered with that took the trick, that lost it.
        self.led = np.zeros((n, SEATS, CARDS), dtype=bool)
        self.took = np.zeros((n, SEATS, CARDS), dtype=bool)
        self.lost = np.zeros((n, SEATS, CARDS), dtype=bool)
        self.let_load = np.zeros((n, SEATS))
        self.trumped_plain = np.zeros((n, SEATS))
        self.n = n
        self.hands = np.zeros((n, SEATS, CARDS), dtype=bool)
        for seat in range(SEATS):
            for slot in range(hands.shape[2]):
                self.hands[np.arange(n), seat, hands[:, seat, slot]] = True
        self.stock = stock.copy()          # (n, 34), drawn from the front
        self.drawn = 0
        self.trump = stock[:, -1].copy()
        self.turn = opening.copy()
        self.lead = np.full(n, -1)          # card led in this trick, -1 if none
        self.points = np.zeros((n, SEATS), dtype=np.int64)
        # Cards gone to each seat's pile.
        self.won = np.zeros((n, SEATS, CARDS), dtype=bool)
        self.plays = 0

    @classmethod
    def shuffle(cls, n, rng, memory=False):
        decks = np.argsort(rng.random((n, CARDS)), axis=1)
        opening = rng.integers(0, SEATS, n)
        hands = np.zeros((n, SEATS, 3), dtype=np.int64)
        for slot in range(3):
            for offset in range(SEATS):
                hands[np.arange(n), (opening + offset) % SEATS, slot] = decks[:, slot * SEATS + offset]
        stock = decks[:, 6:]
        # The card after the hands is turned up and goes under the stock.
        stock = np.concatenate([stock[:, 1:], stock[:, :1]], axis=1)
        return cls(hands, stock, opening, memory)

    @property
    def over(self):
        return self.plays == CARDS

    def legal(self):
        """(n, 40) the cards the seat to play may play: any in hand."""
        return self.hands[np.arange(self.n), self.turn]

    def observe(self, seat=None):
        """(n, FEATURES) what the seat to play (or seat) sees."""
        rows = np.arange(self.n)
        seat = self.turn if seat is None else seat
        other = 1 - seat
        x = np.zeros((self.n, MEMORY_FEATURES if self.memory else FEATURES), dtype=np.float32)
        x[:, 0:40] = self.hands[rows, seat]
        has_lead = self.lead >= 0
        x[rows[has_lead], 40 + self.lead[has_lead]] = 1
        stock_left = len(self.stock[0]) - self.drawn
        # The trump card while it lies under the stock (once drawn, its holder knows it,
        # and so does the other player, who saw who drew it).
        x[rows, 80 + self.trump] = 1 if stock_left else 0
        if not stock_left:
            # Who drew it: the trump card in the other hand, not yet played.
            in_other = self.hands[rows, other, self.trump]
            x[rows[in_other], 80 + self.trump[in_other]] = 1
        x[:, 120:160] = self.won[rows, seat]
        x[:, 160:200] = self.won[rows, other]
        x[rows, 200 + SUIT[self.trump]] = 1
        x[:, 204] = stock_left / 34
        x[:, 205] = self.points[rows, seat] / 120
        x[:, 206] = self.points[rows, other] / 120
        x[:, 207] = has_lead
        x[:, 208] = self.hands[rows, seat].sum(1) / 3
        if self.memory:
            x[:, 209:249] = self.led[rows, other]
            x[:, 249:289] = self.took[rows, other]
            x[:, 289:329] = self.lost[rows, other]
            x[:, 329] = self.let_load[rows, other] / 5
            x[:, 330] = self.trumped_plain[rows, other] / 5
        return x

    def play(self, cards):
        """Plays card[i] for the seat to play in deal i."""
        rows = np.arange(self.n)
        seat = self.turn
        assert self.hands[rows, seat, cards].all(), "a card not in hand"
        self.hands[rows, seat, cards] = False
        self.plays += 1
        if self.plays % 2:
            self.lead = cards.copy()
            self.turn = 1 - seat
            return
        lead, answer = self.lead, cards
        trump_suit = SUIT[self.trump]
        # The second card wins if it beats the first: higher in the led suit, or a trump
        # on a card that is not.
        beats = np.where(SUIT[answer] == SUIT[lead], STRENGTH[answer] > STRENGTH[lead],
                         SUIT[answer] == trump_suit)
        winner = np.where(beats, seat, 1 - seat)
        # Known once the trick is done, as the site's memory has it.
        self.led[rows, 1 - seat, lead] = True
        self.took[rows[beats], seat[beats], answer[beats]] = True
        self.lost[rows[~beats], seat[~beats], answer[~beats]] = True
        load = (POINTS[lead] >= 10) & (SUIT[lead] != trump_suit)
        self.let_load[rows, seat] += load & ~beats
        self.trumped_plain[rows, seat] += beats & (SUIT[answer] == trump_suit) & (POINTS[lead] == 0) & (SUIT[lead] != trump_suit)
        taken = POINTS[lead] + POINTS[answer]
        self.points[rows, winner] += taken
        self.won[rows, winner, lead] = True
        self.won[rows, winner, answer] = True
        self.lead = np.full(self.n, -1)
        self.turn = winner
        if self.drawn < self.stock.shape[1]:
            first, second = self.stock[:, self.drawn], self.stock[:, self.drawn + 1]
            self.hands[rows, winner, first] = True
            self.hands[rows, 1 - winner, second] = True
            self.drawn += 2
