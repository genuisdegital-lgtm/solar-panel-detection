"""Explicit mapping from registered detector labels to the React defect contract.

Healthy detector classes and unknown labels are intentionally not rendered as
defect overlays. Never coerce an unsupported label into a different defect.
"""

FRONTEND_DEFECT_CLASSES = frozenset({"dust", "bird", "leaves", "crack", "surface", "cover"})

_DETECTOR_TO_FRONTEND = {
    "bird_drop": "bird",
    "bird": "bird",  # compatibility with older registered detectors
    "dust": "dust",
    "crack": "crack",
    "cover": "cover",
    "leaves": "leaves",
    "surface": "surface",
}

HEALTHY_DETECTOR_CLASSES = frozenset({"clean", "normal"})


def map_detector_class(class_name: str) -> str | None:
    """Return the matching UI defect class, or None for healthy/unknown labels."""
    return _DETECTOR_TO_FRONTEND.get(class_name)
