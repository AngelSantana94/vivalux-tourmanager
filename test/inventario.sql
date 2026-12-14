-- Ejecutar en el SQL editor de Supabase (solo lectura). Guardar cada resultado en linea-base/ (CSV).

-- 1. Tablas del schema public y si tienen RLS
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;

-- 2. Políticas
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, policyname;

-- 3. Funciones: SECURITY DEFINER y quién puede ejecutarlas
select p.proname, p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by p.proname;

-- 4. Permisos directos (GRANT) de anon y authenticated sobre tablas
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privilegios
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by table_name, grantee order by table_name, grantee;

-- 5. Tablas publicadas en Realtime
select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename;

-- 6. Claves foráneas sin índice que las cubra
select c.conrelid::regclass as tabla, c.conname as restriccion, a.attname as columna
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
where c.contype = 'f' and c.connamespace = 'public'::regnamespace
  and not exists (
    select 1 from pg_index i
    where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
  )
order by 1, 2;

-- 7. Tamaño de cada tabla (datos + índices) y filas aproximadas
select relname as tabla,
       pg_size_pretty(pg_total_relation_size(relid)) as tamano_total,
       pg_total_relation_size(relid) as bytes,
       n_live_tup as filas_aprox
from pg_stat_user_tables order by bytes desc limit 30;

-- 8. Tamaño medio de fila de las tablas que más se leen (para estimar bytes por consulta)
select 'tours' as tabla, count(*) as filas,
       round(avg(pg_column_size(t.*))) as bytes_medios_por_fila,
       pg_size_pretty(sum(pg_column_size(t.*))::bigint) as bytes_select_todo
from public.tours t;

-- 9. Consultas con más tiempo total (requiere la extensión pg_stat_statements)
select left(query, 120) as consulta, calls, round(total_exec_time) as ms_total,
       round(mean_exec_time::numeric, 2) as ms_medio, rows
from pg_stat_statements order by total_exec_time desc limit 20;

-- 10. Trabajos programados (si pg_cron está instalado)
select jobid, schedule, command, active from cron.job order by jobid;
