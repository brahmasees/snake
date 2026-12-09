"""Export a trained policy to ONNX for the game: python export_onnx.py models/ppo_snake.zip"""

import argparse
from pathlib import Path

import torch
import torch.nn as nn
from sb3_contrib import MaskablePPO

from snake_env import SnakeEnv

OUT = Path(__file__).parents[1] / "public" / "models" / "snake.onnx"


class Policy(nn.Module):
    # obs (1, 3, S, S) -> action logits (1, 3); the game masks deadly moves and samples
    def __init__(self, policy):
        super().__init__()
        self.policy = policy

    def forward(self, obs):
        features = self.policy.extract_features(obs, self.policy.pi_features_extractor)
        return self.policy.action_net(self.policy.mlp_extractor.forward_actor(features))


def export(model, out=OUT):
    out.parent.mkdir(parents=True, exist_ok=True)
    shape = (1, *SnakeEnv().observation_space.shape)
    torch.onnx.export(
        Policy(model.policy).eval(),
        torch.zeros(shape),
        out,
        input_names=["obs"],
        output_names=["logits"],
        external_data=False,  # one self-contained file for the game to load
    )
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    print("wrote", export(MaskablePPO.load(args.model, device="cpu"), args.out))
