# YOLOv8 detector — class definitions and real-image validation

**Project:** Solar-Panel-project  
**Model registry entry:** `yolov8s:v1`  
**Weights object:** `models/detector/yolov8-v1/best.pt`  
**Current operating mode:** `AI_ENGINE=mock` (do not change as part of this validation plan)

This document records the agreed class meanings and the validation procedure. It does not activate the detector, change model weights, change database records, or deploy a worker.

## 1. Agreed class dictionary

The numeric IDs and English names must remain exactly as stored in the trained weights and `ai_model_classes`. Arabic meanings are display/documentation labels only.

| ID | Model class | Arabic meaning | Working interpretation |
|---:|---|---|---|
| 0 | `bird_drop` | فضلات طيور | Bird droppings visible on a panel |
| 1 | `clean` | لوح نظيف | Clean panel, free of dust and bird droppings |
| 2 | `dust` | غبار | Dust on a panel |
| 3 | `cover` | تغطية | Covering (the exact physical type/annotation boundary should be confirmed by the AI Engineer) |
| 4 | `crack` | تشقق | Crack / cracking on a panel |
| 5 | `normal` | لوح سليم لا يحتوي على عيوب | Normal, defect-free panel |

### Important annotation rule to confirm

`clean` and `normal` can overlap semantically. For a reliable evaluation, the AI Engineer must document a mutually exclusive rule for choosing between them in the training labels. Until then, preserve both class names and meanings as supplied; do not merge classes or change their defect flags.

The class meanings above are not a claim that every class is currently detected accurately.

## 2. Current technical baseline

The latest registry values recorded for this model are:

- Precision: 0.5563
- Recall: 0.4954
- mAP@50: 0.4917
- mAP@50–95: 0.2681
- F1: 0.5241
- Evaluation split recorded in the registry: `val (saved in checkpoint)`

These are registry-reported validation metrics, not a fresh independent test on operational solar-panel images. Earlier CSV metrics differed, so do not combine the two metric sets or present either as a verified production score until the AI Engineer reconciles their source, split, and evaluation command.

The CPU smoke test already verifies that the registered weights can be downloaded, SHA-256 checked, loaded, class-checked, and run once. Its synthetic image does **not** measure model accuracy.

## 3. Real-image validation protocol

### A. Build a held-out test set

1. Collect real panel images that are authorized for testing.
2. Keep images separate from training and validation data. Record provenance and avoid duplicate or near-duplicate images across splits.
3. Include representative operating conditions: clean panels, dust, bird droppings, cracks, coverings, varied illumination, shadows, camera angles, distances, and backgrounds.
4. Include both defect-present and defect-absent images. Do not make the test set artificially balanced without recording the real class distribution.
5. Have the AI Engineer or qualified annotator label each image and draw ground-truth bounding boxes for every visible target.
6. Resolve the `clean` versus `normal` annotation rule before scoring those classes.
7. Freeze the test set and its annotations before running the final evaluation.

### B. Record one row per image

Use these fields in a CSV/annotation manifest:

```csv
image_id,relative_path,width,height,split,ground_truth_classes,annotator,annotation_status,notes
```

Keep bounding-box annotations in the agreed YOLO format or the annotation tool's export format. Preserve the original image files unchanged.

### C. Run the model without changing thresholds

For the first baseline run, record the current configuration exactly:

- Input size: 640
- Confidence threshold: current configured value (default 0.25 unless overridden by deployment settings)
- IoU/NMS threshold: record the actual Ultralytics/runtime value; do not assume it
- Model identity: `yolov8s:v1`
- Weights SHA-256: `1ff0334343a2b8ef9f8c18a7ce795804dbde4b0c80cf89f4b55665d32667eb9f`

Do not tune thresholds on the held-out test set. If tuning is needed, use a separate validation set and then run the frozen test set once.

### D. Quality-gate cases

The current engine has provisional image-quality gates:

- Minimum side: 640 px
- Blur score: variance of Laplacian must be at least 50

Images that fail a gate return warnings and skip detector inference. These thresholds have not been approved by the AI Engineer. Record gate outcomes separately from detector misses; do not silently discard rejected images. Include a few sub-640 images as a separate quality-gate check, not as the main accuracy sample.

### E. Report required metrics

Report overall and per-class:

- Precision, recall, F1
- mAP@50 and mAP@50–95
- TP, FP, FN and support/count per class
- Confusion matrix
- False positives per image
- Quality-gate pass/fail counts and reasons
- Inference latency (CPU), image dimensions, and hardware/runtime details

Manually review high-confidence false positives and false negatives. Include representative annotated visual examples, but do not expose sensitive site/location metadata.

## 4. Acceptance checklist

- [ ] Test images are held out from training and validation.
- [ ] Ground-truth boxes and class IDs have been reviewed.
- [ ] `clean` versus `normal` rule is documented by the AI Engineer.
- [ ] `cover` annotation meaning is confirmed.
- [ ] Runtime package version is reconciled with the training environment.
- [ ] Confidence and IoU/NMS thresholds are recorded.
- [ ] All test images have a recorded result, including quality-gate failures.
- [ ] Per-class metrics and confusion matrix are produced.
- [ ] False positives and false negatives are manually reviewed.
- [ ] Results are reviewed and approved before changing `AI_ENGINE` from `mock`.

## 5. Safety / deployment boundary

This is a validation plan only. Keep `AI_ENGINE=mock`. Do not enable the real inference worker, change the registered model, change quality thresholds, merge the existing PR, or deploy until the AI Engineer has resolved the annotation and environment questions and the held-out real-image evaluation has been reviewed.
