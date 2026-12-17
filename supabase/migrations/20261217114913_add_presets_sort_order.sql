-- presets にユーザーが決めた表示順（sort_order）を追加する（#56、docs/db-design.md参照）
--
-- - 並べるときは sort_order, created_at, id の順（同じ値になっても表示順が揺れないように）
-- - 番号は大小関係だけに意味があり、削除などで隙間ができても詰め直さない
-- - sort_order を変えられるのは reorder_presets だけ。全件の並びを受け取り、1トランザクションで更新する
-- - 同時に並べ替えた場合は後勝ち
--
-- 本番への反映順：このマイグレーション（supabase db push）を先に適用してから、
-- Web・拡張機能を出すこと。逆にすると、存在しない sort_order 列を select して一覧が取れなくなる。

alter table public.presets add column sort_order integer;

-- 既存の行に、ユーザーごと・作成の古い順で 0, 1, 2, ... を振る（同時刻はidで決める）
update public.presets as p
set sort_order = ranked.position
from (
  select id, row_number() over (partition by user_id order by created_at, id) - 1 as position
  from public.presets
) as ranked
where p.id = ranked.id;

alter table public.presets
  alter column sort_order set not null,
  add constraint presets_sort_order_non_negative check (sort_order >= 0);

-- 一覧の取得（user_id で絞って sort_order, created_at, id 順）に使う。
-- 先頭が user_id なので、user_id だけのインデックスはこれで代わりになる
create index presets_user_id_sort_order_idx
  on public.presets (user_id, sort_order, created_at, id);
drop index public.presets_user_id_idx;

-- クライアント（anon / authenticated）が書ける列を絞る。
-- sort_order を直接書けると、極端な値（integer の最大値など）を入れたとき、
-- 次の作成で「最大値 + 1」があふれてプリセットを作れなくなるため。
-- sort_order は作成時のトリガーと reorder_presets だけが書く。
revoke insert, update on public.presets from anon, authenticated;
grant insert (user_id, name, urls) on public.presets to authenticated;
grant update (name, urls) on public.presets to authenticated;

-- 作成時に sort_order を指定しなければ、そのユーザーの末尾（最大値 + 1）にする
create function public.set_preset_sort_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sort_order is null then
    select coalesce(max(sort_order) + 1, 0)
    into new.sort_order
    from public.presets
    where user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger presets_set_sort_order
  before insert on public.presets
  for each row
  execute function public.set_preset_sort_order();

-- ログイン中のユーザーのプリセットの並び順を、ordered_ids の順（0, 1, 2, ...）にする。
--
-- ordered_ids は、そのユーザーのプリセット全件を重複なく並べたものでなければならない。
-- 一部だけだと番号が重複して順番が混ざり、別の端末で追加・削除された後の古い一覧だと
-- 気づかないまま並べてしまうため、どちらもエラーにする（呼び出し側は一覧を取り直す）。
--
-- sort_order 列はクライアントから書けないので security definer で動かす。
-- RLSが効かない代わりに、auth.uid() の行だけを対象にする。
create function public.reorder_presets(ordered_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_ids uuid[];
begin
  if current_user_id is null then
    raise exception 'login required' using errcode = '42501';
  end if;
  if ordered_ids is null then
    raise exception 'ordered_ids is required' using errcode = '22023';
  end if;
  if cardinality(ordered_ids) <> (select count(distinct id) from unnest(ordered_ids) as t(id)) then
    raise exception 'ordered_ids must not contain duplicates' using errcode = '22023';
  end if;

  -- 比べている間に別のリクエストで並べ替え・削除されないよう、本人の行をロックする
  select coalesce(array_agg(id), '{}')
  into current_ids
  from (
    select id from public.presets where user_id = current_user_id for update
  ) as locked;

  if cardinality(ordered_ids) <> cardinality(current_ids) or not (ordered_ids @> current_ids) then
    raise exception 'ordered_ids must contain exactly all of your presets'
      using errcode = '22023', hint = 'stale';
  end if;

  -- 順番が変わる行だけを更新する（変わらない行の updated_at を動かさない）
  update public.presets as p
  set sort_order = t.position - 1
  from unnest(ordered_ids) with ordinality as t(id, position)
  where p.id = t.id
    and p.user_id = current_user_id
    and p.sort_order is distinct from t.position - 1;
end;
$$;

revoke execute on function public.reorder_presets(uuid[]) from public, anon;
grant execute on function public.reorder_presets(uuid[]) to authenticated;
