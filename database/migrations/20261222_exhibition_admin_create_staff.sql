-- Allows global Administrators or active Exhibition Admins to create a new
-- Exhibition Staff account and assign them to the specified exhibition with
-- explicit staff permissions, without elevating global profile privileges.
CREATE OR REPLACE FUNCTION public.create_exhibition_staff_user(
  exhibition_id_arg uuid,
  username_or_email text,
  password_text     text,
  display_name_text text,
  phone_text        text DEFAULT '',
  permissions_arg   jsonb DEFAULT '["overview"]'::jsonb
)
RETURNS uuid LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth, extensions AS $$
DECLARE
  new_user_id     uuid;
  formatted_email text;
BEGIN
  IF NOT (public.is_admin() OR public.is_exhibition_admin(exhibition_id_arg)) THEN
    RAISE EXCEPTION 'Unauthorized: Only Administrators or Exhibition Admins of this exhibition can create staff accounts.';
  END IF;

  formatted_email := lower(trim(username_or_email));
  IF formatted_email = '' THEN
    RAISE EXCEPTION 'Invalid: Username or email is required.';
  END IF;
  IF position('@' IN formatted_email) = 0 THEN
    formatted_email := formatted_email || '@exnav.local';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = formatted_email) THEN
    RAISE EXCEPTION 'Conflict: The username or email is already taken.';
  END IF;

  IF length(password_text) < 6 THEN
    RAISE EXCEPTION 'Invalid: Password must be at least 6 characters.';
  END IF;

  IF trim(coalesce(display_name_text, '')) = '' THEN
    RAISE EXCEPTION 'Invalid: Full Name is required.';
  END IF;

  new_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email,
    encrypted_password, email_confirmed_at, recovery_sent_at,
    last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new,
    recovery_token, is_super_admin
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id, 'authenticated', 'authenticated', formatted_email,
    crypt(password_text, gen_salt('bf')), now(), NULL, NULL,
    '{"provider": "email", "providers": ["email"]}',
    jsonb_build_object('name', trim(display_name_text), 'is_anonymous', false),
    now(), now(), '', '', '', '', false
  );

  INSERT INTO public.profiles (id, email, name, phone, role, is_anonymous)
  VALUES (
    new_user_id,
    formatted_email,
    trim(display_name_text),
    NULLIF(trim(coalesce(phone_text, '')), ''),
    'visitor',
    false
  )
  ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name,
      phone = EXCLUDED.phone,
      role = 'visitor',
      is_anonymous = false;

  INSERT INTO public.exhibition_members (exhibition_id, user_id, role, permissions, status)
  VALUES (
    exhibition_id_arg,
    new_user_id,
    'staff',
    coalesce(permissions_arg, '["overview"]'::jsonb),
    'active'
  )
  ON CONFLICT (exhibition_id, user_id) DO UPDATE
  SET role = 'staff',
      permissions = EXCLUDED.permissions,
      status = 'active';

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_exhibition_staff_user(uuid, text, text, text, text, jsonb) TO authenticated;
