import { beforeEach, describe, expect, it, vi } from 'vitest';
const { updateUser } = vi.hoisted(() => ({ updateUser: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { updateUser } } }));
import { changeOwnPassword } from '@/lib/change-own-password';
describe('Self password changes', () => {
  beforeEach(() => { updateUser.mockReset(); updateUser.mockResolvedValue({ error: null }); });
  it('updates only the signed-in account using its current password', async () => {
    await changeOwnPassword('current-password', 'new-password', 'new-password');
    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ password: 'new-password', current_password: 'current-password' });
  });
  it('requires the current password', async () => {
    await expect(changeOwnPassword('', 'new-password', 'new-password')).rejects.toThrow();
    expect(updateUser).not.toHaveBeenCalled();
  });
  it('rejects mismatched confirmation', async () => {
    await expect(changeOwnPassword('current-password', 'new-password', 'different-password')).rejects.toThrow();
    expect(updateUser).not.toHaveBeenCalled();
  });
  it('propagates invalid current password errors without succeeding', async () => {
    updateUser.mockResolvedValue({ error: { message: 'Invalid current password' } });
    await expect(changeOwnPassword('wrong-password', 'new-password', 'new-password')).rejects.toThrow('Invalid current password');
  });
});