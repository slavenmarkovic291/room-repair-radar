import { supabase } from '@/integrations/supabase/client';

export async function changeOwnPassword(currentPassword: string, password: string, confirmation: string) {
  if (!currentPassword) throw new Error('Enter your current password');
  if (password.length < 8) throw new Error('Password: at least 8 characters');
  if (password !== confirmation) throw new Error('New passwords do not match');
  const { error } = await supabase.auth.updateUser({ password, current_password: currentPassword });
  if (error) throw new Error(error.message);
}