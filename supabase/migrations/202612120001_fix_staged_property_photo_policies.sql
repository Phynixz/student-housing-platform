alter policy "landlords read own staged detail photos"
on storage.objects
using (
  bucket_id = 'property-detail-staging'
  and array_length(storage.foldername(storage.objects.name), 1) = 2
  and exists (
    select 1
    from public.property_detail_submissions submission
    join public.properties property on property.id = submission.property_id
    join public.providers provider on provider.id = submission.provider_id
    where property.id::text = (storage.foldername(storage.objects.name))[1]
      and submission.id::text = (storage.foldername(storage.objects.name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
      and provider.provider_type in ('landlord', 'property_manager')
  )
);

alter policy "landlords upload own staged detail photos"
on storage.objects
with check (
  bucket_id = 'property-detail-staging'
  and array_length(storage.foldername(storage.objects.name), 1) = 2
  and exists (
    select 1
    from public.property_detail_submissions submission
    join public.properties property on property.id = submission.property_id
    join public.providers provider on provider.id = submission.provider_id
    where property.id::text = (storage.foldername(storage.objects.name))[1]
      and submission.id::text = (storage.foldername(storage.objects.name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
      and provider.provider_type in ('landlord', 'property_manager')
      and submission.status in ('draft', 'changes_requested')
  )
);
