-- ORO Admin Firebase Auth migration.
-- Run on the same Supabase project used by the storefront.
begin;

create table if not exists public.firebase_admin_users (
  firebase_uid text primary key,
  email text not null,
  role text not null default 'staff' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now()
);

alter table public.firebase_admin_users enable row level security;
revoke all on public.firebase_admin_users from public, anon, authenticated;
grant select on public.firebase_admin_users to authenticated;
grant all on public.firebase_admin_users to service_role;

drop policy if exists "Firebase staff can read own role" on public.firebase_admin_users;
create policy "Firebase staff can read own role"
on public.firebase_admin_users for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

-- Firebase staff can upload/update/delete product images using their Firebase JWT.
drop policy if exists "Staff can upload ORO product images" on storage.objects;
create policy "Firebase staff can upload ORO product images"
on storage.objects for insert to authenticated
with check (
  bucket_id='product-images'
  and exists (
    select 1 from public.firebase_admin_users a
    where a.firebase_uid=(select auth.jwt()->>'sub')
  )
);

drop policy if exists "Staff can update ORO product images" on storage.objects;
create policy "Firebase staff can update ORO product images"
on storage.objects for update to authenticated
using (
  bucket_id='product-images'
  and exists (
    select 1 from public.firebase_admin_users a
    where a.firebase_uid=(select auth.jwt()->>'sub')
  )
)
with check (
  bucket_id='product-images'
  and exists (
    select 1 from public.firebase_admin_users a
    where a.firebase_uid=(select auth.jwt()->>'sub')
  )
);

drop policy if exists "Staff can delete ORO product images" on storage.objects;
create policy "Firebase staff can delete ORO product images"
on storage.objects for delete to authenticated
using (
  bucket_id='product-images'
  and exists (
    select 1 from public.firebase_admin_users a
    where a.firebase_uid=(select auth.jwt()->>'sub')
  )
);

commit;

-- Add the initial owner only after their Firebase account exists and email is verified:
-- insert into public.firebase_admin_users(firebase_uid,email,role)
-- values ('FIREBASE_UID_FROM_AUTHENTICATION','verified-owner@example.com','owner');
-- Never grant owner/admin by email supplied from the browser.
