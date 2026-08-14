"""
KinetiX — TBAN (Temporal Body-Angle Network)
Conv1D + Multi-Head Attention classifier for exercise recognition.
Input: (batch, 30, 12) — 30 frames of 12 joint angles (normalized).
Output: dict with logits, form_score, joint_risk.
"""

import torch  # type: ignore
import torch.nn as nn  # type: ignore


class TBAN(nn.Module):
    def __init__(self, num_classes: int):
        super().__init__()

        self.conv1 = nn.Sequential(
            nn.Conv1d(12, 64, kernel_size=3, padding=1),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.Dropout(0.2),
        )

        self.conv2 = nn.Sequential(
            nn.Conv1d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm1d(128),
            nn.ReLU(),
            nn.Dropout(0.2),
        )

        self.conv3 = nn.Sequential(
            nn.Conv1d(128, 128, kernel_size=3, padding=1),
            nn.BatchNorm1d(128),
            nn.ReLU(),
        )

        self.attention = nn.MultiheadAttention(
            embed_dim=128, num_heads=4, batch_first=True, dropout=0.1
        )
        self.layer_norm = nn.LayerNorm(128)

        self.dense = nn.Sequential(
            nn.Linear(128, 256),
            nn.ReLU(),
            nn.Dropout(0.3),
        )

        self.classifier = nn.Linear(256, num_classes)
        self.form_head = nn.Sequential(nn.Linear(256, 1), nn.Sigmoid())
        self.joint_head = nn.Sequential(nn.Linear(256, 12), nn.Sigmoid())

    def forward(self, x):
        """
        x: (batch, 30, 12) — sequence of normalized angle vectors
        Returns dict: logits, form_score, joint_risk
        """
        # Reshape for Conv1d: (batch, channels=12, seq=30)
        x = x.permute(0, 2, 1)
        x = self.conv1(x)
        x = self.conv2(x)
        x = self.conv3(x)

        # Back to (batch, seq=30, features=128) for attention
        x = x.permute(0, 2, 1)

        attn_out, _ = self.attention(x, x, x)
        x = self.layer_norm(x + attn_out)

        # Global average pooling over time dimension
        x = x.mean(dim=1)  # (batch, 128)

        features = self.dense(x)  # (batch, 256)

        return {
            "logits": self.classifier(features),
            "form_score": self.form_head(features),
            "joint_risk": self.joint_head(features),
        }

    @classmethod
    def load(cls, weights_path: str, device: str = "cuda"):
        """
        Load a trained TBAN checkpoint.
        Returns: (model, class_map, full_checkpoint)
        """
        checkpoint = torch.load(weights_path, map_location=device, weights_only=False)
        model = cls(num_classes=checkpoint["num_classes"])
        model.load_state_dict(checkpoint["model_state"])
        model.eval().to(device)
        return model, checkpoint["class_map"], checkpoint
