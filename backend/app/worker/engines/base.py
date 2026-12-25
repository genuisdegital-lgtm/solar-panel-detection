"""The contract with the AI engine (docs/ai_contract.md, sections 1 and 5)."""

from typing import Protocol


class InferenceError(Exception):
    """A failure the worker knows how to explain.

    `message` is shown to the END USER (stored in inspections.error_message):
    never put paths, keys, hostnames or stack traces in it.
    """

    def __init__(self, code: str, message: str, retryable: bool = False):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message
        self.retryable = retryable


class Engine(Protocol):
    def run_inference(self, image_path: str) -> dict: ...
