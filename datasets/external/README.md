# External solar-panel image datasets

This directory tracks public datasets that can be used to build an independently annotated evaluation set for Solar-Panel-project.

## Selected source

**Solar panel inspection dataset (2025)**  
Repository: https://github.com/IsuruMunasinghe98/solar-panel-inspection-dataset  
Paper: https://arxiv.org/abs/2509.05348  
License: CC BY 4.0 (the dataset README requires attribution to both the original source author and the derivative dataset authors).

The paper describes a COCO-annotated object-detection dataset for solar-panel contaminants and defects. Its five source categories are Bird Drop, Clean, Dusty, Electrical, and Physical. It reports a balanced split of 140 train, 30 validation, and 20 test images per category, but also describes augmentation/resampling. Prefer original, non-augmented samples for a real-world holdout test.

## Important class-mapping restrictions

Do not copy these source labels directly into our six-class model without manual review:

| Our class | Source category | Mapping |
|---|---|---|
| bird_drop | Bird Drop | Candidate match; verify each annotation |
| clean | Clean | Candidate match; verify definition |
| dust | Dusty | Candidate match; verify each annotation |
| cover | Electrical / Physical | No valid direct mapping; do not auto-map |
| crack | Physical | Only manually confirmed cracks; Physical also includes other damage |
| normal | Clean / no-fault | Not equivalent without reviewing the source definition |

The external dataset is for an independent evaluation benchmark. It must not be mixed into the model's training set or counted as ground truth for our classes until mappings and boxes have been reviewed by a human annotator.

## Current acquisition status

The source and license have been identified, but the image archive has **not** been copied into this repository. Do not report the dataset as locally available until the images and COCO annotation JSON are downloaded, their file counts and checksums are recorded, and attribution is retained.

## Required next steps

1. Download the source dataset from its public repository or its linked Roboflow source.
2. Keep the original images and COCO annotations unchanged under an external-source folder.
3. Record source URL, license, authors, version, image count, and SHA-256 checksums.
4. Create a separate reviewed subset with our six class IDs only after manual class mapping and bounding-box verification.
5. Keep train/validation/test images separate from any images used to train the current YOLO weights.
