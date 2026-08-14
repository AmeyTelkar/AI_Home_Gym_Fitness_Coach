"""
KinetiX — MongoDB Connection (Motor async driver)
"""

from motor.motor_asyncio import AsyncIOMotorClient  # type: ignore
import os

MONGO_URL = os.getenv("MONGO_URL", "mongodb://127.0.0.1:27017")

client = AsyncIOMotorClient(MONGO_URL)
db = client["kinetix_db"]


def get_collection(name: str):
    """Get a MongoDB collection by name."""
    return db[name]
