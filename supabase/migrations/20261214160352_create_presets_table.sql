-- presets: ユーザーごとのタブプリセット（docs/db-design.md参照）
create table public.presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index presets_user_id_idx on public.presets (user_id);

-- updated_at を更新のたびに自動で今の時刻にする
create function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger presets_set_updated_at
  before update on public.presets
  for each row
  execute function public.set_updated_at();

-- RLS: 本人のpresetsのみ読み書きできる
alter table public.presets enable row level security;

create policy "presets_select_own"
  on public.presets for select
  using (auth.uid() = user_id);

create policy "presets_insert_own"
  on public.presets for insert
  with check (auth.uid() = user_id);

create policy "presets_update_own"
  on public.presets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "presets_delete_own"
  on public.presets for delete
  using (auth.uid() = user_id);
