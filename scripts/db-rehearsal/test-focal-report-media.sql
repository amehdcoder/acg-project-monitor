-- Exercise the live restrictive policy, not a copied predicate.
WITH policy AS (
  SELECT replace(replace(replace(qual,
    'facility_restricted_user(auth.uid())', 'restricted'),
    'focal_media_scope(auth.uid(), name)', 'in_scope'),
    'auth.uid()', 'uid') AS expression
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects'
    AND policyname = 'focal_media_read_guard'
)
SELECT query_to_xml(format($test$
  WITH cases(label, bucket_id, name, owner, uid, restricted, in_scope, expected) AS (
    VALUES
    ('own report', 'beneficiary-media', 'project/eye-reports/photo', '11111111-1111-1111-1111-111111111111'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, true, false, true),
    ('another staff report', 'beneficiary-media', 'project/eye-reports/photo', '22222222-2222-2222-2222-222222222222'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, true, false, false),
    ('unowned report', 'beneficiary-media', 'project/eye-reports/photo', null::uuid, '11111111-1111-1111-1111-111111111111'::uuid, true, false, false),
    ('own but out-of-scope beneficiary', 'beneficiary-media', 'project/person/photo', '11111111-1111-1111-1111-111111111111'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, true, false, false),
    ('in-scope beneficiary', 'beneficiary-media', 'project/person/photo', null::uuid, '11111111-1111-1111-1111-111111111111'::uuid, true, true, true),
    ('unrestricted staff', 'beneficiary-media', 'project/eye-reports/photo', null::uuid, '11111111-1111-1111-1111-111111111111'::uuid, false, false, true)
  )
  SELECT label, coalesce((%s), false) = expected AS passed FROM cases
$test$, expression), false, false, '') AS results
FROM policy;