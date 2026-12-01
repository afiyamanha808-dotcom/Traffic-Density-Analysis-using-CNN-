"""Vehicle class names and optional trained TorchScript CNN integration."""

import os
import cv2
import numpy as np


VEHICLE_CATEGORIES = [
    "Cars",
    "Bikes/Motorcycles",
    "Buses",
    "Trucks",
    "Auto-rickshaws",
    "Bicycles",
    "Vans",
]

CATEGORY_BY_LABEL = {
    "car": "Cars",
    "cars": "Cars",
    "motorcycle": "Bikes/Motorcycles",
    "motorcycles": "Bikes/Motorcycles",
    "bike": "Bikes/Motorcycles",
    "bikes": "Bikes/Motorcycles",
    "bus": "Buses",
    "buses": "Buses",
    "truck": "Trucks",
    "trucks": "Trucks",
    "auto-rickshaw": "Auto-rickshaws",
    "autorickshaw": "Auto-rickshaws",
    "auto rickshaw": "Auto-rickshaws",
    "bicycle": "Bicycles",
    "bicycles": "Bicycles",
    "van": "Vans",
    "vans": "Vans",
}

COCO_VEHICLE_LABELS = {
    "bicycle": "Bicycles",
    "car": "Cars",
    "motorcycle": "Bikes/Motorcycles",
    "bus": "Buses",
    "truck": "Trucks",
}


def category_for_label(label):
    normalized = str(label).strip().lower().replace("_", " ")
    return CATEGORY_BY_LABEL.get(normalized)


class CustomVehicleClassifier:
    """Optional trained TorchScript crop classifier; absent weights means no claim."""

    def __init__(self, model_path=None, confidence=0.6):
        self.model_path = model_path or os.getenv("CUSTOM_CNN_MODEL_PATH")
        self.confidence = confidence
        self.labels = VEHICLE_CATEGORIES
        self.model = None
        if self.model_path and os.path.isfile(self.model_path):
            import torch

            self.model = torch.jit.load(self.model_path, map_location="cpu").eval()

    @property
    def ready(self):
        return self.model is not None

    def classify(self, crop):
        if not self.ready or crop is None or crop.size == 0:
            return None

        import torch

        rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(rgb, (224, 224), interpolation=cv2.INTER_AREA)
        tensor = torch.from_numpy(np.ascontiguousarray(resized)).permute(2, 0, 1).float() / 255.0
        mean = torch.tensor([0.485, 0.456, 0.406]).view(3, 1, 1)
        std = torch.tensor([0.229, 0.224, 0.225]).view(3, 1, 1)
        with torch.inference_mode():
            output = self.model(((tensor - mean) / std).unsqueeze(0))
        if isinstance(output, (tuple, list)):
            output = output[0]
        if isinstance(output, dict):
            output = output.get("logits")
        if output is None or output.ndim != 2 or output.shape[1] != len(self.labels):
            raise ValueError("Custom CNN must return seven logits in VEHICLE_CATEGORIES order.")
        probabilities = torch.softmax(output, dim=1)[0]
        confidence, index = torch.max(probabilities, dim=0)
        score = float(confidence)
        if score < self.confidence:
            return None
        return {"category": self.labels[int(index)], "confidence": score}
