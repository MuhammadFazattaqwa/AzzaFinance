-- Optional evidence storage. Upload UI is deferred; objects cannot be public.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('receipts','receipts',false,5242880,array['image/jpeg','image/png','application/pdf'])
on conflict(id) do nothing;
create policy receipts_read on storage.objects for select to authenticated
using(bucket_id='receipts' and public.has_membership(((storage.foldername(name))[1])::uuid));
create policy receipts_insert on storage.objects for insert to authenticated
with check(bucket_id='receipts' and public.has_membership(((storage.foldername(name))[1])::uuid));
