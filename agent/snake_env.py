"""Python port of src/core (rules must match exactly, see tests/test_parity.py) plus a Gymnasium env."""

from dataclasses import dataclass, field, replace

import gymnasium as gym
import numpy as np

DELTAS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
OPPOSITE = {"up": "down", "down": "up", "left": "right", "right": "left"}
CLOCKWISE = ["up", "right", "down", "left"]


@dataclass(frozen=True)
class Settings:
    width: int = 17
    height: int = 15
    wrap: bool = False
    food_count: int = 1


@dataclass(frozen=True)
class State:
    settings: Settings
    snake: list  # (x, y) tuples, head first
    dir: str
    food: list
    score: int = 0
    status: str = "playing"
    rng: int = 0


# Python ints never overflow; these mimic JavaScript's 32-bit integer math so the RNG matches
def _i32(x):
    return (x + 2**31) % 2**32 - 2**31


def _imul(a, b):
    return _i32((a * b) & 0xFFFFFFFF)


def random(rng):
    """mulberry32, bit-for-bit identical to src/core/rng.ts."""
    nxt = _i32(rng + 0x6D2B79F5)
    t = _imul(nxt ^ ((nxt & 0xFFFFFFFF) >> 15), 1 | nxt)
    t = _i32(_i32(t + _imul(t ^ ((t & 0xFFFFFFFF) >> 7), 61 | t)) ^ t)
    return ((t ^ ((t & 0xFFFFFFFF) >> 14)) & 0xFFFFFFFF) / 4294967296, nxt


def create_game(settings, seed):
    cx, cy = settings.width // 2, settings.height // 2
    snake = [(cx - i, cy) for i in range(3)]
    return _spawn_food(State(settings, snake, "right", [], rng=seed))


def step(state, direction):
    if state.status != "playing":
        return state
    s = state.settings
    d = state.dir if direction == OPPOSITE[state.dir] else direction
    dx, dy = DELTAS[d]
    head = (state.snake[0][0] + dx, state.snake[0][1] + dy)
    if s.wrap:
        head = (head[0] % s.width, head[1] % s.height)
    elif not (0 <= head[0] < s.width and 0 <= head[1] < s.height):
        return replace(state, dir=d, status="dead")

    ate = head in state.food
    body = state.snake if ate else state.snake[:-1]
    if head in body:
        return replace(state, dir=d, status="dead")

    snake = [head] + body
    if not ate:
        return replace(state, dir=d, snake=snake)
    nxt = _spawn_food(
        replace(state, dir=d, snake=snake, food=[f for f in state.food if f != head], score=state.score + 1)
    )
    return replace(nxt, status="won") if len(snake) == s.width * s.height else nxt


def _spawn_food(state):
    rng, food, s = state.rng, list(state.food), state.settings
    while len(food) < s.food_count:
        taken = set(state.snake) | set(food)
        empty = [(x, y) for y in range(s.height) for x in range(s.width) if (x, y) not in taken]
        if not empty:
            break
        value, rng = random(rng)
        food.append(empty[int(value * len(empty))])
    return replace(state, food=food, rng=rng)


class SnakeEnv(gym.Env):
    """Actions are relative to the heading: 0 turn left, 1 straight, 2 turn right."""

    def __init__(self, settings=Settings()):
        self.settings = settings
        self.action_space = gym.spaces.Discrete(3)
        size = 2 * max(settings.width, settings.height) - 1  # big enough to see the whole board from any cell
        self.observation_space = gym.spaces.Box(0, 1, (3, size, size), np.float32)
        # board offset of every view cell for each heading; turning the view keeps the snake facing up
        x, y = np.meshgrid(np.arange(size) - size // 2, np.arange(size) - size // 2)
        self._offsets = {}
        for d in CLOCKWISE:
            self._offsets[d] = (x, y)
            x, y = -y, x

    def reset(self, seed=None, options=None):
        super().reset(seed=seed)
        self.state = create_game(self.settings, int(self.np_random.integers(-(2**31), 2**31)))
        self.since_food = 0
        return self._obs(), {}

    def step(self, action):
        prev_score, prev_dist = self.state.score, self._food_distance()
        self.state = step(self.state, self._turn(action))
        ate = self.state.score > prev_score
        self.since_food = 0 if ate else self.since_food + 1
        # starving counts as death so circling is not a safe dodge; a short limit keeps the penalty felt
        starved = self.since_food > 100 + len(self.state.snake)
        if self.state.status == "dead" or starved:
            reward = -1.0
        elif ate:
            reward = 1.0
        else:
            reward = 0.01 if self._food_distance() < prev_dist else -0.01
        terminated = self.state.status != "playing" or starved
        return self._obs(), reward, terminated, False, {"score": self.state.score}

    def _turn(self, action):
        return CLOCKWISE[(CLOCKWISE.index(self.state.dir) + action - 1) % 4]

    def action_masks(self):
        # MaskablePPO never picks a move that dies at once; if every move dies, allow all
        mask = np.array([step(self.state, self._turn(a)).status != "dead" for a in range(3)])
        return mask if mask.any() else np.ones(3, bool)

    def _food_distance(self):
        hx, hy = self.state.snake[0]
        return min((abs(fx - hx) + abs(fy - hy) for fx, fy in self.state.food), default=0)

    def _obs(self):
        # channels: body (fades toward the tail so the agent sees which cells free up first), food, wall
        s, snake = self.settings, self.state.snake
        board = np.zeros((2, s.height, s.width), np.float32)
        for i, (x, y) in enumerate(snake[1:], start=1):
            board[0, y, x] = (len(snake) - i) / len(snake)
        for x, y in self.state.food:
            board[1, y, x] = 1
        dx, dy = self._offsets[self.state.dir]
        x, y = snake[0][0] + dx, snake[0][1] + dy
        if s.wrap:
            x, y = x % s.width, y % s.height
        inside = (x >= 0) & (x < s.width) & (y >= 0) & (y < s.height)
        obs = np.zeros(self.observation_space.shape, np.float32)
        obs[:2, inside] = board[:, y[inside], x[inside]]
        obs[2] = ~inside
        return obs
