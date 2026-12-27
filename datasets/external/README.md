# External solar-panel image datasets

This directory tracks public datasets and a small external image sample for independent evaluation of Solar-Panel-project.

## Selected source

**Solar panel inspection dataset (2025)**  
Repository: https://github.com/IsuruMunasinghe98/solar-panel-inspection-dataset  
Paper: https://arxiv.org/abs/2509.05348  
License: CC BY 4.0 (attribute both the original source author and derivative dataset authors).

The paper describes a COCO-annotated object-detection dataset with five source categories: Bird Drop, Clean, Dusty, Electrical, and Physical. The authors report separate train/validation/test splits and training-only augmentation. The five images currently in `images/` are a small sample for smoke testing, not a representative or verified test split.

## Current repository contents and annotation status

- `images/` contains five selected external JPEGs used by the real-image inference smoke test.
- No corresponding COCO annotation JSON, YOLO `labels/` files, or source `data.yaml`/class-index file has been added to this repository branch.
- The source filenames provide category hints only; they are not verified ground truth. In particular, do not treat `Electrical-17` or `Physical-49` as a definitive per-image label without the original annotation.
- The upstream paper describes annotations in COCO JSON format. Its class order and per-image boxes must be retrieved from the exact source dataset version before any conversion or comparison.

## Provisional class mapping — manual review required

| Our class | Source category | Mapping |
|---|---|---|
| `bird_drop` | Bird Drop | Candidate match; verify each annotation |
| `clean` | Clean | Candidate match; verify definition |
| `dust` | Dusty | Candidate match; verify each annotation |
| `cover` | Electrical / Physical | No valid direct mapping; do not auto-map |
| `crack` | Physical | Only manually confirmed cracks; Physical may include other damage |
| `normal` | Clean / no-fault | Not equivalent without reviewing the source definition |

The external sample is for independent evaluation. Do not mix it into the training set or count it as ground truth for our six classes until source annotations, class definitions, and bounding boxes have been reviewed by a human.

## Required next steps

1. Retrieve the exact upstream dataset version and its COCO annotation JSON.
2. Preserve original images and annotations unchanged, with source URL, license, authors, version, image count, and SHA-256 checksums.
3. Match annotation image records to the five local filenames; inspect the Electrical-17 annotation first.
4. Create a separate reviewed subset using our six class IDs only after manual class mapping and bounding-box verification.
5. Keep train/validation/test images separate from all images used to train the current YOLO weights.
