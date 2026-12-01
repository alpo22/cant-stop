# Can't Stop

A dependency-free Python implementation of the dice game *Can't Stop*.

## Run

The game engine is importable as `cant_stop`. To play a simple terminal game:

```bash
python -m cant_stop
```

Run the tests with:

```bash
python -m unittest discover
```

The `Game` class supports two to four players. Each turn creates temporary
column runners; calling `Turn.stop()` commits them, while a roll with no legal
pairing busts and discards them. Completing three columns wins the game.