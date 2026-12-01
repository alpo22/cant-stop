"""Play a minimal interactive Can't Stop game in a terminal."""

from .game import Game, IllegalMoveError


def main() -> None:
    game = Game()
    while game.winner is None:
        turn = game.start_turn()
        print(f"\nPlayer {turn.player + 1}'s turn")
        while not turn.busted:
            roll = turn.roll_dice()
            print("Roll:", roll.dice, "pairings:", roll.pairings)
            if turn.busted:
                print("Bust! Temporary progress is lost.")
                game.bust()
                break
            print("Legal pairings:", turn.legal_pairings())
            choice = input("Pairing (0-2), or s to stop: ").strip().lower()
            if choice == "s":
                try:
                    turn.stop()
                except IllegalMoveError as error:
                    print(error)
                    continue
                break
            try:
                turn.move(int(choice))
            except (ValueError, IllegalMoveError) as error:
                print(error)
                continue
    print(f"Player {game.winner + 1} wins!")


if __name__ == "__main__":
    main()
