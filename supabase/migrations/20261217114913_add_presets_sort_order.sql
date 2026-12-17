-- presets にユーザーが決めた表示順（sort_order）を追加する（#56、docs/db-design.md参照）
--
-- - 並べるときは sort_order, created_at の順（同じ値になっても表示順が揺れないように）
-- - 番号は大小関係だけに意味があり、削除などで隙間ができても詰め直さない
-- - 並べ替えは reorder_presets でまとめて1トランザクションで更新する。同時に並べ替えた場合は後勝ち

alter table public.presets add column sort_order integer;

-- 既存の行に、ユーザーごと・作成の古い順で 0, 1, 2, ... を振る（同時刻はidで決める）
update public.presets as p
set sort_order = ranked.position
from (
  select id, row_number() over (partition by user_id order by created_at, id) - 1 as position
  from public.presets
) as ranked
where p.id = ranked.id;

alter table public.presets alter column sort_order set not null;

-- 一覧の取得（user_id で絞って sort_order, created_at 順）に使う。
-- 先頭が user_id なので、user_id だけのインデックスはこれで代わりになる
create index presets_user_id_sort_order_idx
  on public.presets (user_id, sort_order, created_at);
drop index public.presets_user_id_idx;

-- 作成時に sort_order を指定しなければ、そのユーザーの末尾（最大値 + 1）にする。
-- 呼び出し元の権限で動くので、RLSにより本人の行だけから最大値を求める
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

-- 並び順をまとめて更新する。ordered_ids の順に 0, 1, 2, ... を振る。
-- security invoker なのでRLSが効き、本人以外の行のIDが含まれていても更新されない
create function public.reorder_presets(ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if ordered_ids is null then
    raise exception 'ordered_ids is required';
  end if;
  if cardinality(ordered_ids) <> (select count(distinct id) from unnest(ordered_ids) as t(id)) then
    raise exception 'ordered_ids must not contain duplicates';
  end if;

  update public.presets as p
  set sort_order = t.position - 1
  from unnest(ordered_ids) with ordinality as t(id, position)
  where p.id = t.id;
end;
$$;

revoke execute on function public.reorder_presets(uuid[]) from public, anon;
grant execute on function public.reorder_presets(uuid[]) to authenticated;
