import unittest

from cant_stop import COLUMN_LENGTHS, Game, IllegalMoveError


class CantStopTest(unittest.TestCase):
    def test_pairings_and_temporary_progress(self):
        game = Game()
        turn = game.start_turn()
        roll = turn.roll_dice((1, 2, 2, 2))
        self.assertEqual(roll.pairings, ((3, 4), (3, 4), (3, 4)))
        turn.move(0)
        self.assertEqual(turn.runners, {3: 1, 4: 1})
        self.assertEqual(game.positions[0], {})
        turn.stop()
        self.assertEqual(game.positions[0], {3: 1, 4: 1})
        self.assertEqual(game.current_player, 1)

    def test_invalid_column_is_rejected(self):
        turn = Game().start_turn()
        turn.roll_dice((1, 2, 2, 2))
        with self.assertRaises(IllegalMoveError):
            turn.move(0, (3, 5))

    def test_bust_discards_runners(self):
        game = Game()
        game.positions[0][3] = 3
        game.positions[0][4] = 3
        turn = game.start_turn()
        turn.roll_dice((1, 1, 1, 1))  # every pairing is (2, 2), and column 2 is unavailable
        self.assertTrue(turn.busted)
        self.assertEqual(turn.runners, {})
        game.bust()
        self.assertEqual(game.positions[0], {3: 3, 4: 3})
        self.assertEqual(game.current_player, 1)

    def test_claiming_three_columns_wins(self):
        game = Game()
        for column in (3, 4, 5):
            game.positions[0][column] = COLUMN_LENGTHS[column] - 1
        turn = game.start_turn()
        turn.roll_dice((1, 2, 1, 3))
        turn.move(0, (3, 4))
        turn.stop()
        self.assertIsNone(game.winner)
        # The other player takes a turn, then player 1 claims column 5.
        other = game.start_turn()
        other.roll_dice((1, 4, 1, 4))
        other.move(0)
        other.stop()
        turn = game.start_turn()
        turn.roll_dice((1, 4, 2, 4))
        turn.move(0, (5, 6))
        turn.stop()
        self.assertEqual(game.winner, 0)


if __name__ == "__main__":
    unittest.main()
