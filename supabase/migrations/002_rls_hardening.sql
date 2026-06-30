-- HireReady RLS Hardening Migration
-- Replaces broad "for all" policies with explicit per-operation policies.
-- Enforces per-user access with RLS policies (each user can only SELECT/INSERT/UPDATE/DELETE their own rows).

-- ============================================================
-- PROFILES
-- ============================================================
drop policy if exists "Users manage own profile" on public.profiles;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = user_id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = user_id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "profiles_delete_own"
  on public.profiles for delete
  using (auth.uid() = user_id);

-- ============================================================
-- APPLICATIONS
-- ============================================================
drop policy if exists "Users manage own applications" on public.applications;

create policy "applications_select_own"
  on public.applications for select
  using (auth.uid() = user_id);

create policy "applications_insert_own"
  on public.applications for insert
  with check (auth.uid() = user_id);

create policy "applications_update_own"
  on public.applications for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "applications_delete_own"
  on public.applications for delete
  using (auth.uid() = user_id);

-- ============================================================
-- ANALYSES
-- ============================================================
drop policy if exists "Users manage own analyses" on public.analyses;

create policy "analyses_select_own"
  on public.analyses for select
  using (auth.uid() = user_id);

create policy "analyses_insert_own"
  on public.analyses for insert
  with check (auth.uid() = user_id);

create policy "analyses_update_own"
  on public.analyses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "analyses_delete_own"
  on public.analyses for delete
  using (auth.uid() = user_id);
