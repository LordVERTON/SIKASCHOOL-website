-- Application structure only. No business rows, credentials, sequence values or
-- Supabase-managed Auth/Storage internals are exported. App triggers on Auth
-- tables are included when they call a public application function.
WITH relations AS (
  SELECT c.* FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')
), functions AS (
  SELECT p.* FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.prokind IN ('f','p')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')
), identities AS (
  SELECT p.oid,'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' AS signature FROM functions p
), roles AS (
  SELECT oid,rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
  UNION ALL SELECT 0::oid,'PUBLIC'
), object_grants AS (
  SELECT 'relation:'||c.relname AS object,r.rolname AS role,a.privilege_type,a.is_grantable
  FROM relations c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,c.relowner))) a JOIN roles r ON r.oid=a.grantee
  UNION ALL
  SELECT 'function:'||i.signature,r.rolname,a.privilege_type,a.is_grantable
  FROM functions p JOIN identities i ON i.oid=p.oid CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a JOIN roles r ON r.oid=a.grantee
)
SELECT jsonb_build_object(
  'relations',coalesce((SELECT jsonb_object_agg(c.relname,jsonb_build_object('kind',c.relkind,'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity,'replica_identity',c.relreplident,'options',c.reloptions,'view',CASE WHEN c.relkind IN ('v','m') THEN pg_get_viewdef(c.oid,true) END)) FROM relations c),'{}'),
  'columns',coalesce((SELECT jsonb_object_agg(c.relname||'.'||a.attname,jsonb_build_object('type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid),'identity',a.attidentity,'generated',a.attgenerated,'collation',CASE WHEN a.attcollation<>0 THEN a.attcollation::regcollation::text END)) FROM relations c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE c.relkind<>'S'),'{}'),
  'constraints',coalesce((SELECT jsonb_object_agg(c.relname||'.'||k.conname,jsonb_build_object('definition',pg_get_constraintdef(k.oid,true),'validated',k.convalidated,'deferrable',k.condeferrable,'initially_deferred',k.condeferred)) FROM relations c JOIN pg_constraint k ON k.conrelid=c.oid),'{}'),
  'indexes',coalesce((SELECT jsonb_object_agg(ci.relname,jsonb_build_object('definition',pg_get_indexdef(i.indexrelid),'valid',i.indisvalid,'unique',i.indisunique,'primary',i.indisprimary)) FROM relations c JOIN pg_index i ON i.indrelid=c.oid JOIN pg_class ci ON ci.oid=i.indexrelid),'{}'),
  'functions',coalesce((SELECT jsonb_object_agg(i.signature,jsonb_build_object('definition',pg_get_functiondef(p.oid),'security_definer',p.prosecdef,'strict',p.proisstrict,'volatility',p.provolatile,'parallel',p.proparallel,'config',p.proconfig)) FROM functions p JOIN identities i ON i.oid=p.oid),'{}'),
  'policies',coalesce((SELECT jsonb_object_agg(p.tablename||'.'||p.policyname,jsonb_build_object('mode',p.permissive,'roles',p.roles,'command',p.cmd,'using',p.qual,'check',p.with_check)) FROM pg_policies p JOIN relations c ON c.relname=p.tablename WHERE p.schemaname='public'),'{}'),
  'triggers',coalesce((SELECT jsonb_object_agg(n.nspname||'.'||c.relname||'.'||t.tgname,jsonb_build_object('definition',pg_get_triggerdef(t.oid,true),'enabled',t.tgenabled)) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT t.tgisinternal AND (c.oid IN (SELECT oid FROM relations) OR (n.nspname='auth' AND t.tgfoid IN (SELECT oid FROM functions)))),'{}'),
  'enums',coalesce((SELECT jsonb_object_agg(t.typname,(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype='e'),'{}'),
  'sequences',coalesce((SELECT jsonb_object_agg(c.relname,jsonb_build_object('type',format_type(s.seqtypid,NULL),'start',s.seqstart,'increment',s.seqincrement,'minimum',s.seqmin,'maximum',s.seqmax,'cache',s.seqcache,'cycle',s.seqcycle)) FROM relations c JOIN pg_sequence s ON s.seqrelid=c.oid),'{}'),
  'grants',coalesce((SELECT jsonb_object_agg(object||':'||role||':'||privilege_type,is_grantable) FROM object_grants),'{}'),
  'default_grants',coalesce((SELECT jsonb_object_agg(coalesce(n.nspname,'*')||':'||d.defaclobjtype::text||':'||r.rolname||':'||a.privilege_type,a.is_grantable) FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace CROSS JOIN LATERAL aclexplode(d.defaclacl) a JOIN roles r ON r.oid=a.grantee WHERE d.defaclrole='postgres'::regrole AND (d.defaclnamespace=0 OR n.nspname='public')),'{}'),
  'public_schema_grants',coalesce((SELECT jsonb_object_agg(r.rolname||':'||a.privilege_type,a.is_grantable) FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a JOIN roles r ON r.oid=a.grantee WHERE n.nspname='public'),'{}'),
  'migrations',coalesce((SELECT jsonb_agg(version ORDER BY version) FROM supabase_migrations.schema_migrations),'[]')
);
