# API Phase 3 — Inspections (pour le dev React)

Base URL : `/api/v1` — header `Authorization: Bearer <access_token Supabase>` sur toutes les routes.

## Flux d'envoi d'une image
1. React envoie l'image **directement** au bucket Storage `originals` (client Supabase, jeton de l'utilisateur) au chemin :
   `{organization_id}/{user_id}/{uuid}.jpg|.jpeg|.png`  (JPEG/PNG, 1 KB – 50 MB)
2. React appelle `POST /api/v1/inspections` :
```json
{ "organization_id": "...", "storage_path": "{org}/{user}/{uuid}.jpg",
  "panel_id": null, "idempotency_key": "uuid-généré-côté-client (8–128 car.)" }
```
3. Réponse : **201** (créée) ou **200** (rejeu de la même `idempotency_key` → même inspection, rien n'est relancé). En cas de coupure réseau, renvoyer la même requête avec la même clé est sans risque.
4. Interroger `GET /inspections/{id}` jusqu'à `status` = `completed` ou `failed`.

## Endpoints
| Méthode | Route | Rôle |
|---|---|---|
| POST | `/organizations` | crée une organisation, le créateur devient `manager` → 201 `{id,name,role}` |
| GET | `/me`, `/organizations/{id}/membership` | profil / rôle |
| POST | `/inspections` | voir ci-dessus |
| GET | `/inspections?organization_id=&status=&limit=20&offset=0` | liste paginée (limit 1–100). Manager : toute l'organisation ; technicien : ses inspections seulement |
| GET | `/inspections/{id}` | détail : `detections[]`, `anomalies[]`, `images[]`, `defect_count`, `needs_retake` |
| GET | `/inspections/{id}/images` | URLs signées (valides 600 s, `Cache-Control: no-store`) — ne pas les stocker |

## Statuts
`queued → processing → completed | failed`. Photo de mauvaise qualité = `completed` avec `needs_retake: true` (+ `quality_warnings`) : proposer de reprendre la photo.
Chaque détection a `is_defect` : `clean` et `normal` ne sont **pas** des défauts. Les coordonnées `bbox` = `[x1,y1,x2,y2]` en pixels de l'image originale.

## Erreurs
401 jeton absent/invalide · 403 pas membre de l'organisation · 404 inspection inexistante **ou non visible** (technicien → inspection d'un collègue) · 409 conflit (chemin déjà utilisé) · 413 image > 50 MB · 422 validation (chemin invalide, fichier non uploadé/trop petit/pas une vraie image JPEG/PNG, extension ≠ contenu) · 502 Storage indisponible.
