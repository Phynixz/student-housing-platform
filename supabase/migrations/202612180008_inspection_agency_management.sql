-- The agency manages inspections; landlords retain read access to their properties.
drop policy if exists "providers can update requests for own properties"
  on public.inspection_requests;
