-- クライアント側でuser_idを明示的に指定しなくても、ログイン中のユーザーが自動で
-- セットされるようにする（RLSのinsertポリシー auth.uid() = user_id を満たすため）
alter table public.presets
  alter column user_id set default auth.uid();
