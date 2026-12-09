"""Train a MaskablePPO agent on SnakeEnv: python train.py --steps 5000000"""

import argparse

import torch.nn as nn
from sb3_contrib import MaskablePPO
from stable_baselines3.common.callbacks import CheckpointCallback
from stable_baselines3.common.env_util import make_vec_env
from stable_baselines3.common.torch_layers import BaseFeaturesExtractor
from stable_baselines3.common.vec_env import SubprocVecEnv

from snake_env import SnakeEnv


class SmallCNN(BaseFeaturesExtractor):
    # SB3's default CNN expects images of at least 36x36; the view is 33x33
    def __init__(self, space, features_dim=256):
        super().__init__(space, features_dim)
        c, h, w = space.shape
        self.net = nn.Sequential(
            nn.Conv2d(c, 32, 3, padding=1),
            nn.ReLU(),
            nn.Conv2d(32, 64, 3, stride=2, padding=1),
            nn.ReLU(),
            nn.Flatten(),
            nn.Linear(64 * ((h + 1) // 2) * ((w + 1) // 2), features_dim),
            nn.ReLU(),
        )

    def forward(self, x):
        return self.net(x)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=5_000_000)
    args = parser.parse_args()

    env = make_vec_env(SnakeEnv, n_envs=8, seed=0, vec_env_cls=SubprocVecEnv)
    model = MaskablePPO(
        "CnnPolicy",
        env,
        policy_kwargs={"features_extractor_class": SmallCNN, "normalize_images": False},
        n_steps=512,
        batch_size=1024,
        n_epochs=4,
        learning_rate=2.5e-4,
        ent_coef=0.01,
        device="cpu",
        verbose=1,
    )
    # save_freq counts calls across all 8 envs, so this saves every 500k game steps
    model.learn(args.steps, callback=CheckpointCallback(500_000 // 8, "models", "ppo"))
    model.save("models/ppo_snake")
