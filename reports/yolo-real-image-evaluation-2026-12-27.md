# Preliminary YOLO Real-Image Evaluation

**Date:** 2026-12-27  
**Branch:** `integration/frontend-backend`  
**Model:** registered `yolov8s-v1` / `best.pt` loaded from Supabase Storage  
**Run:** [GitHub Actions run 52106080166](https://github.com/MbDevDz/Solar-Panel-project/actions/runs/52106080166)

## Scope and limitations

Five external 640x640 images were selected for a functional inference check. The registered model was downloaded and verified by the workflow, and inference completed on CPU. This is a small qualitative sample, **not** a statistically valid accuracy evaluation. The source filenames/categories are dataset hints, not independently verified ground-truth labels. No mAP, precision, recall, or accuracy is calculated from these five examples.

## Results

| Image | YOLO output | Confidence | Quality gate | Visual review |
|---|---|---:|---|---|
| `Bird-100` | `bird_drop` | 64.87% | PASS | Visible widespread surface spots/soiling on panels; bird-drop interpretation is plausible, but the exact cause is not proven by visual inspection. |
| `Clean-10` | `clean` | 97.06% | PASS | Panels appear visually clean; prediction is consistent with the image. |
| `Dust-106` | `dust` | 88.94% | PASS | Panels appear relatively uniform with some surface haze/soiling; dust prediction is plausible but not definitive from this single image. |
| `Electrical-17` | `clean` 60.11% and `normal` 51.88% | two overlapping near-full-frame boxes | PASS | A visible thin irregular line/possible crack is present. The model did not detect `crack`; the simultaneous `clean` + `normal` outputs are a concerning false/ambiguous result. Requires human review. |
| `Physical-49` | `crack` | 78.98% | PASS | Extensive visible cell/glass cracking; `crack` prediction is consistent with the image. |


## Bounding-box and cross-class overlap inspection

The GitHub Actions log contains the original coordinates for every prediction. For `Electrical-17`, the two outputs are:

| Class | Confidence | Bounding box [x1, y1, x2, y2] |
|---|---:|---|
| `clean` | 60.11% | [0.00, 0.92, 639.14, 640.00] |
| `normal` | 51.88% | [0.00, 1.64, 638.61, 640.00] |

Their intersection-over-union (IoU) is approximately **0.998**, so these are effectively two predictions for the same near-full-frame region, not two spatially distinct findings. They have different class IDs. Standard class-aware YOLO non-maximum suppression can retain highly overlapping boxes when their predicted classes differ; therefore this observation alone does not prove that post-processing is broken or that same-class duplicate suppression failed. It does show a cross-class disagreement between `clean` and `normal`.

No inference or post-processing settings were changed. Do not add class-agnostic suppression or merge these classes as a quick fix: that would change model behavior and requires agreement from the AI engineer and product definition.

## Runtime and quality

- Images processed: 5
- Quality gate passed: 5/5
- Quality gate failed: 0
- Image dimensions: 640 x 640 each
- Detection times (ms): 376, 259, 259, 269, 274
- Mean detection time: 287.4 ms
- Total pipeline times (ms): 397, 263, 264, 273, 278
- Mean total time: 295.0 ms

Quality-gate success only means the images passed the configured input checks; it does not mean detections are correct.

## Findings and recommended follow-up

1. **Review the Electrical-17 miss first.** It visibly contains a possible crack, while YOLO returned `clean` and `normal`. The current repository branch has no matching YOLO label file, COCO annotation JSON, or source class-index file, so its source label cannot yet be verified locally. Retrieve the exact upstream COCO annotation file and match its image record before deciding whether this is a model miss or a source-label mismatch. Do not change thresholds or weights.
2. Inspect predicted bounding boxes, especially near-full-frame boxes and overlapping/conflicting detections. Verify whether the inference post-processing is returning duplicate boxes.
3. Obtain trusted ground-truth labels/YOLO annotations for a larger held-out sample. Then calculate per-class precision, recall, F1, confusion matrix, mAP50, and mAP50-95.
4. Keep external evaluation images separate from training data. Do not relabel or train on these images based only on filename hints.
5. Keep `AI_ENGINE=mock` and the registered weights unchanged until a reviewed evaluation set and approval are available.

## Conclusion

The real-image batch inference workflow passed technically and detected plausible `bird_drop`, `clean`, `dust`, and `crack` cases. However, the Electrical-17 result demonstrates a meaningful potential miss/confusion. The current evidence supports continued evaluation only; it does **not** justify activating YOLO in production.
