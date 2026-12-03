BEGIN;

SET LOCAL lock_timeout = '5s';
LOCK TABLE public.lotes_compra, public.materiais_embalagem IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  table_name text;
  duplicate_row record;
  candidate text;
  suffix bigint;
  taken boolean;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['lotes_compra', 'materiais_embalagem']
  LOOP
    FOR duplicate_row IN EXECUTE format(
      'SELECT id, nome FROM (
         SELECT id, nome, created_at,
                row_number() OVER (PARTITION BY nome ORDER BY created_at, id) AS position
         FROM public.%I
       ) AS ranked
       WHERE position > 1
       ORDER BY nome, created_at, id', table_name
    )
    LOOP
      suffix := 2;
      LOOP
        candidate := duplicate_row.nome || '-' || suffix;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE nome = $1)', table_name)
          INTO taken USING candidate;
        EXIT WHEN NOT taken;
        suffix := suffix + 1;
      END LOOP;

      EXECUTE format('UPDATE public.%I SET nome = $1 WHERE id = $2', table_name)
        USING candidate, duplicate_row.id;
    END LOOP;
  END LOOP;
END
$$;

CREATE UNIQUE INDEX lotes_compra_nome_key ON public.lotes_compra (nome);
CREATE UNIQUE INDEX materiais_embalagem_nome_key ON public.materiais_embalagem (nome);

ALTER TABLE public."Review" DROP CONSTRAINT IF EXISTS "Review_userId_productId_key";
DROP INDEX IF EXISTS public."Review_userId_productId_key";

COMMIT;
