import json
from dataclasses import replace
from pathlib import Path

from gymnasium.utils.env_checker import check_env

from snake_env import Settings, SnakeEnv, create_game, step

FIXTURE = Path(__file__).parents[2] / "tests" / "fixtures" / "parity.json"


def as_dict(state):
    cell = lambda c: {"x": c[0], "y": c[1]}
    return {
        "snake": [cell(c) for c in state.snake],
        "dir": state.dir,
        "food": [cell(c) for c in state.food],
        "score": state.score,
        "status": state.status,
        "rng": state.rng,
    }


def test_matches_typescript_engine():
    for case in json.loads(FIXTURE.read_text()):
        s = case["settings"]
        state = create_game(Settings(s["width"], s["height"], s["wrap"], s["foodCount"]), case["seed"])
        for i, (move, expected) in enumerate(zip(case["moves"], case["states"])):
            state = step(state, move)
            assert as_dict(state) == expected, f"seed {case['seed']} diverged at step {i}"


def test_observation_matches_game_encoder():
    cases = json.loads(FIXTURE.read_text())
    for expected in json.loads((FIXTURE.parent / "observations.json").read_text()):
        case = cases[expected["case"]]
        s = case["settings"]
        settings = Settings(s["width"], s["height"], s["wrap"], s["foodCount"])
        state = create_game(settings, case["seed"])
        for move in case["moves"][: expected["step"] + 1]:
            state = step(state, move)
        env = SnakeEnv(settings)  # the view depends on wrap
        env.state = state
        obs = env._obs().ravel()
        assert [[int(i), float(obs[i])] for i in obs.nonzero()[0]] == expected["nonzero"]


def test_env_follows_gymnasium_api():
    check_env(SnakeEnv(), skip_render_check=True)


def test_random_play_ends_and_rewards_eating():
    env = SnakeEnv()
    env.reset(seed=0)
    env.action_space.seed(0)
    for _ in range(10_000):
        _, reward, terminated, truncated, info = env.step(env.action_space.sample())
        assert reward in (-1.0, 1.0, 0.01, -0.01)
        if terminated or truncated:
            break
    assert terminated


def test_mask_blocks_instant_death():
    env = SnakeEnv()
    env.reset(seed=0)
    env.state = replace(env.state, snake=[(16, 7), (15, 7), (14, 7)], dir="right")
    assert env.action_masks().tolist() == [True, False, True]
