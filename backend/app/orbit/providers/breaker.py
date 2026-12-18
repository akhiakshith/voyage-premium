from __future__ import annotations

import time
from typing import Callable


class CircuitBreaker:
    """closed -> open after `threshold` consecutive failures -> half-open after `cooldown_s`.

    In half-open exactly one trial call is allowed; success closes the circuit,
    failure re-opens it for another cooldown.
    """

    def __init__(self, threshold: int = 3, cooldown_s: float = 60.0, clock: Callable[[], float] = time.monotonic):
        self.threshold, self.cooldown_s, self._clock = threshold, cooldown_s, clock
        self.failures = 0
        self.opened_at: float | None = None
        self._trial_out = False

    @property
    def state(self) -> str:
        if self.opened_at is None:
            return "closed"
        if self._clock() - self.opened_at >= self.cooldown_s:
            return "half_open"
        return "open"

    def allow(self) -> bool:
        s = self.state
        if s == "closed":
            return True
        if s == "half_open" and not self._trial_out:
            self._trial_out = True
            return True
        return False

    def success(self) -> None:
        self.failures, self.opened_at, self._trial_out = 0, None, False

    def failure(self) -> None:
        self.failures += 1
        self._trial_out = False
        if self.failures >= self.threshold or self.opened_at is not None:
            self.opened_at = self._clock()
