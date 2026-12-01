"""Core rules for the board game Can't Stop.

The module deliberately contains no UI or random global state, so callers can
provide dice in tests or use the included command-line interface.
"""

from dataclasses import dataclass, field
import random
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

COLUMN_LENGTHS: Dict[int, int] = {
    2: 0, 3: 3, 4: 3, 5: 4, 6: 5, 7: 6,
    8: 5, 9: 4, 10: 3, 11: 2, 12: 0,
}
PLAYABLE_COLUMNS = tuple(range(3, 12))
BUST = "bust"


class IllegalMoveError(ValueError):
    """Raised when a requested move is not legal."""


class GameOverError(RuntimeError):
    """Raised when a turn is started after a winner has been determined."""


@dataclass(frozen=True)
class DiceRoll:
    """A four-die roll and its three possible pairings."""

    dice: Tuple[int, int, int, int]

    def __post_init__(self) -> None:
        if len(self.dice) != 4 or any(die not in range(1, 7) for die in self.dice):
            raise ValueError("a roll must contain four six-sided dice")

    @property
    def pairings(self) -> Tuple[Tuple[int, int], Tuple[int, int], Tuple[int, int]]:
        a, b, c, d = self.dice
        return ((a + b, c + d), (a + c, b + d), (a + d, b + c))


@dataclass
class Turn:
    """Mutable state for the active player's turn."""

    player: int
    game: "Game"
    runners: Dict[int, int] = field(default_factory=dict)
    roll: Optional[DiceRoll] = None
    stopped: bool = False
    busted: bool = False

    def roll_dice(self, dice: Optional[Sequence[int]] = None) -> DiceRoll:
        if self.stopped or self.busted:
            raise IllegalMoveError("the turn has ended")
        values = tuple(dice) if dice is not None else tuple(
            random.randint(1, 6) for _ in range(4)
        )
        self.roll = DiceRoll(values)  # type: ignore[arg-type]
        if not self.legal_pairings():
            self.busted = True
            self.runners.clear()
        return self.roll

    def legal_pairings(self) -> Tuple[int, ...]:
        """Return pairing indexes that can advance at least one runner."""
        if self.roll is None:
            return ()
        return tuple(
            index for index, pairing in enumerate(self.roll.pairings)
            if any(self._can_advance(column) for column in pairing)
        )

    def move(self, pairing: int, columns: Optional[Iterable[int]] = None) -> Dict[int, int]:
        """Apply one pairing, returning the updated temporary runner positions.

        For a pairing with two different sums, ``columns`` selects which sum
        advances which column. If omitted, the sums are assigned to their own
        columns when possible. A repeated sum advances one column twice.
        """
        if self.roll is None or self.busted or self.stopped:
            raise IllegalMoveError("roll before moving and before ending the turn")
        if pairing not in self.legal_pairings():
            raise IllegalMoveError("that dice pairing cannot be played")
        sums = self.roll.pairings[pairing]
        selected = tuple(columns) if columns is not None else self._default_columns(sums)
        if len(selected) != len(sums):
            raise IllegalMoveError("select one column for each pair")
        if any(column not in PLAYABLE_COLUMNS for column in selected):
            raise IllegalMoveError("columns must be between 3 and 11")
        if any(column != total for column, total in zip(selected, sums)):
            raise IllegalMoveError("each selected column must match its pair sum")
        if any(not self._can_advance(column) for column in selected):
            raise IllegalMoveError("a selected column cannot be advanced")
        updated = dict(self.runners)
        for column, amount in zip(selected, sums):
            updated[column] = updated.get(
                column, self.game.positions[self.player].get(column, 0)
            ) + 1
            if updated[column] > COLUMN_LENGTHS[column]:
                raise IllegalMoveError("a runner cannot pass the top of a column")
        self.runners = updated
        return dict(self.runners)

    def stop(self) -> None:
        if self.busted:
            raise IllegalMoveError("a busted turn cannot be stopped")
        if not self.runners:
            raise IllegalMoveError("move before stopping")
        self.game._commit(self)
        self.stopped = True

    def _can_advance(self, column: int) -> bool:
        if column not in PLAYABLE_COLUMNS or self.game.claimed.get(column) is not None:
            return False
        position = self.runners.get(column, self.game.positions[self.player].get(column, 0))
        return position < COLUMN_LENGTHS[column]

    def _default_columns(self, sums: Tuple[int, int]) -> Tuple[int, int]:
        result: List[int] = []
        for total in sums:
            choices = [
                column for column in PLAYABLE_COLUMNS
                if column == total and self._can_advance(column)
            ]
            if not choices:
                raise IllegalMoveError("choose columns matching the dice sums")
            result.append(choices[0])
        return tuple(result)


class Game:
    """A Can't Stop game for two to four players."""

    def __init__(self, players: int = 2) -> None:
        if players not in range(2, 5):
            raise ValueError("Can't Stop supports two to four players")
        self.player_count = players
        self.current_player = 0
        self.positions: List[Dict[int, int]] = [dict() for _ in range(players)]
        self.claimed: Dict[int, Optional[int]] = {column: None for column in PLAYABLE_COLUMNS}
        self.winner: Optional[int] = None
        self._active: Optional[Turn] = None

    def start_turn(self) -> Turn:
        if self.winner is not None:
            raise GameOverError("the game is over")
        if self._active is not None:
            raise IllegalMoveError("the current turn must end first")
        self._active = Turn(self.current_player, self)
        return self._active

    def _commit(self, turn: Turn) -> None:
        for column, position in turn.runners.items():
            self.positions[turn.player][column] = position
            if position == COLUMN_LENGTHS[column]:
                self.claimed[column] = turn.player
        if sum(owner == turn.player for owner in self.claimed.values()) >= 3:
            self.winner = turn.player
        self.current_player = (self.current_player + 1) % self.player_count
        self._active = None

    def bust(self) -> None:
        """End a busted turn without saving its temporary runners."""
        if self._active is None or not self._active.busted:
            raise IllegalMoveError("the active turn has not busted")
        self._active = None
        self.current_player = (self.current_player + 1) % self.player_count
