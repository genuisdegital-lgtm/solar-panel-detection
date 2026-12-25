-- =====================================================================
-- 005_model_registry.sql  |  Real trained detector (YOLOv8s) in the registry
-- Run AFTER 001..003.
--
-- Source: best.pt + metrics_test.csv from the training run (Colab, train1).
--   Ultralytics 8.4.247, task=detect, base=yolov8s.pt, imgsz=640, batch=16
--   epochs=100 (configured), patience=20, optimizer=MuSGD, seed=0
--   classes (id order): 0 bird_drop, 1 clean, 2 dust, 3 cover, 4 crack, 5 normal
--
-- What this does:
--   1. ai_models gets columns for weights, config and metrics.
--   2. The placeholder detector row from 001 ('yolov8') becomes the real 'yolov8s' v1.
--   3. New table ai_model_classes: the classes of EACH model version, with a flag
--      saying whether the class is a defect (clean / normal are NOT defects).
--   4. Private bucket 'models' for the weights (service_role only, no policies).
-- =====================================================================

-- ---------- 1. ai_models: weights, config, metrics ----------
alter table public.ai_models
  add column if not exists framework      text,
  add column if not exists task           text,
  add column if not exists weights_bucket text,
  add column if not exists weights_path   text,
  add column if not exists weights_sha256 text,
  add column if not exists train_config   jsonb not null default '{}'::jsonb,
  add column if not exists metrics        jsonb not null default '{}'::jsonb;

-- ---------- 2. The real detector ----------
-- Rename the placeholder seeded by 001 (if it is still there), then upsert.
update public.ai_models
set    name = 'yolov8s'
where  kind = 'detector' and name = 'yolov8' and version = 'v1';

insert into public.ai_models
  (kind, name, version, description, framework, task,
   weights_bucket, weights_path, weights_sha256, train_config, metrics)
values (
  'detector', 'yolov8s', 'v1',
  'YOLOv8s baseline, 6 classes, trained on Colab (run train1)',
  'ultralytics 8.4.247',
  'detect',
  'models',
  'detector/yolov8s-v1/best.pt',
  '2d9f31208b245c83980384ffc5c8f643eda1709382b8e6a622f2267f9e73bb3a',
  jsonb_build_object(
    'base_weights', 'yolov8s.pt',
    'imgsz',        640,
    'batch',        16,
    'epochs',       100,
    'patience',     20,
    'optimizer',    'MuSGD',
    'seed',         0
  ),
  jsonb_build_object(
    'split', 'test',
    'all', jsonb_build_object(
      'precision', 0.7111, 'recall', 0.7020, 'f1', 0.7065,
      'map50', 0.6838, 'map50_95', 0.3584),
    'per_class', jsonb_build_object(
      'bird_drop', jsonb_build_object('precision', 0.4619, 'recall', 0.4120, 'f1', 0.4356, 'map50', 0.3191, 'map50_95', 0.1889),
      'clean',     jsonb_build_object('precision', 0.6356, 'recall', 0.6324, 'f1', 0.6340, 'map50', 0.5970, 'map50_95', 0.4669),
      'dust',      jsonb_build_object('precision', 0.6947, 'recall', 0.5622, 'f1', 0.6215, 'map50', 0.5443, 'map50_95', 0.3633),
      'cover',     jsonb_build_object('precision', 0.8047, 'recall', 0.8065, 'f1', 0.8056, 'map50', 0.8436, 'map50_95', 0.2337),
      'crack',     jsonb_build_object('precision', 0.8366, 'recall', 0.8644, 'f1', 0.8503, 'map50', 0.8821, 'map50_95', 0.4845),
      'normal',    jsonb_build_object('precision', 0.8329, 'recall', 0.9348, 'f1', 0.8809, 'map50', 0.9165, 'map50_95', 0.4129)
    )
  )
)
on conflict (kind, name, version) do update
set description    = excluded.description,
    framework      = excluded.framework,
    task           = excluded.task,
    weights_bucket = excluded.weights_bucket,
    weights_path   = excluded.weights_path,
    weights_sha256 = excluded.weights_sha256,
    train_config   = excluded.train_config,
    metrics        = excluded.metrics;

-- ---------- 3. Classes of each model version ----------
create table if not exists public.ai_model_classes (
  model_id   uuid     not null references public.ai_models (id) on delete cascade,
  class_id   smallint not null check (class_id >= 0),
  class_name text     not null,
  label_fr   text,
  is_defect  boolean  not null,    -- false for 'clean' / 'normal': not a defect to report
  primary key (model_id, class_id),
  unique (model_id, class_name)
);

insert into public.ai_model_classes (model_id, class_id, class_name, label_fr, is_defect)
select m.id, c.class_id, c.class_name, c.label_fr, c.is_defect
from public.ai_models m
cross join (values
  (0, 'bird_drop', 'Fientes d''oiseaux',                 true),
  (1, 'clean',     'Panneau propre',                     false),
  (2, 'dust',      'Poussière / sable',                  true),
  (3, 'cover',     'Recouvrement (définition à confirmer)', true),   -- TO CONFIRM with the AI person
  (4, 'crack',     'Fissure',                            true),
  (5, 'normal',    'Panneau normal',                     false)
) as c(class_id, class_name, label_fr, is_defect)
where m.kind = 'detector' and m.name = 'yolov8s' and m.version = 'v1'
on conflict (model_id, class_id) do update
set class_name = excluded.class_name,
    label_fr   = excluded.label_fr,
    is_defect  = excluded.is_defect;

-- Read-only for clients (the registry is written by migrations / the backend only)
alter table public.ai_model_classes enable row level security;

drop policy if exists "ai_model_classes_select" on public.ai_model_classes;
create policy "ai_model_classes_select" on public.ai_model_classes
  for select to authenticated
  using (true);

revoke all on public.ai_model_classes from anon;
revoke insert, update, delete on public.ai_model_classes from authenticated;

-- ---------- 4. Private bucket for the weights ----------
-- No policies on purpose: only the backend/worker (service_role) can read or write it.
-- Upload best.pt to:  models / detector/yolov8s-v1/best.pt
insert into storage.buckets (id, name, public, file_size_limit)
values ('models', 'models', false, 52428800)
on conflict (id) do update
  set public          = excluded.public,
      file_size_limit = excluded.file_size_limit;
