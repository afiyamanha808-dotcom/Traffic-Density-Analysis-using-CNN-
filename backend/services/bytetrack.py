"""Configure Ultralytics ByteTrack for systems where the native lap DLL is blocked."""

import sys
import types
import numpy as np


def configure_bytetrack_assignment():
    """Use Ultralytics' supported NumPy assignment fallback when lap cannot load."""
    try:
        import lap

        lap.lapjv(np.zeros((1, 1)), extend_cost=True, return_cost=False)
        return "lap"
    except Exception:
        lap_fallback = types.ModuleType("lap")
        lap_fallback.__version__ = "ultralytics-numpy-assignment-fallback"
        sys.modules["lap"] = lap_fallback

    from ultralytics.trackers.utils import matching

    if not getattr(matching, "_uses_numpy_assignment_fallback", False):
        original_assignment = matching.linear_assignment

        def linear_assignment(cost_matrix, thresh, use_lap=True):
            return original_assignment(cost_matrix, thresh, use_lap=False)

        matching.linear_assignment = linear_assignment
        matching._uses_numpy_assignment_fallback = True
    return "numpy"
