"""Mean and best score of a trained model over seeded games: python evaluate.py models/ppo_snake.zip"""

import argparse

import torch
from stable_baselines3 import PPO

from snake_env import SnakeEnv


def evaluate(model, games=100):
    torch.manual_seed(0)  # makes the sampled moves, and so the score, reproducible
    env = SnakeEnv()
    scores = []
    for seed in range(games):
        obs, _ = env.reset(seed=seed)
        done = False
        while not done:
            # sample like the game does; always taking the top move loops forever on repeated boards
            action, _ = model.predict(obs, deterministic=False)
            obs, _, terminated, truncated, info = env.step(int(action))
            done = terminated or truncated
        scores.append(info["score"])
    return sum(scores) / games, max(scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model")
    parser.add_argument("--games", type=int, default=100)
    args = parser.parse_args()
    mean, best = evaluate(PPO.load(args.model, device="cpu"), args.games)
    print(f"mean {mean:.1f}  best {best}  over {args.games} games")
