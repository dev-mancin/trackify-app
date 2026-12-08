import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { demoGroups } from '@/lib/demo';
import { supabase } from '@/lib/supabase';

export type Group = {
  id: string;
  name: string;
  invite_code: string;
  role: 'admin' | 'member' | 'viewer';
  members: number;
  photo_url?: string | null;
};

export type Member = { user_id: string; role: Group['role']; name: string; avatar_url: string | null };

export const ROLE_LABEL: Record<Group['role'], string> = {
  admin: 'Admin',
  member: 'Miembro',
  viewer: 'Solo lectura',
};

const NEED_LOGIN = 'Esta función necesita una cuenta real (no el modo demo).';

function translate(msg: string) {
  if (/inválido|invalid/i.test(msg)) return 'Código de invitación inválido.';
  if (/muy corto/i.test(msg)) return 'El nombre es muy corto.';
  return msg;
}

export function useMyGroups() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['groups', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Group[]> => {
      if (!session) {
        return demoGroups.map((g) => ({
          id: g.id,
          name: g.name,
          invite_code: 'demo',
          role: 'admin' as const,
          members: g.members,
        }));
      }
      const { data, error } = await supabase.rpc('my_groups');
      if (error) throw new Error(error.message);
      return (data ?? []).map((g: Group) => ({ ...g, members: Number(g.members) }));
    },
  });
}

export function useCreateGroup() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<string> => {
      if (!session) throw new Error(NEED_LOGIN);
      const { data, error } = await supabase.rpc('create_group', { group_name: name });
      if (error) throw new Error(translate(error.message));
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

export function useJoinGroup() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string): Promise<string> => {
      if (!session) throw new Error(NEED_LOGIN);
      const { data, error } = await supabase.rpc('join_group', { code: code.trim().toLowerCase() });
      if (error) throw new Error(translate(error.message));
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

export function useGroupMembers(groupId: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['group-members', groupId],
    enabled: Boolean(session),
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from('group_members')
        .select('user_id, role, profiles(display_name, avatar_url)')
        .eq('group_id', groupId);
      if (error) throw new Error(error.message);
      return (data ?? []).map((m: any) => ({
        user_id: m.user_id,
        role: m.role,
        name: m.profiles?.display_name || 'Miembro',
        avatar_url: m.profiles?.avatar_url ?? null,
      }));
    },
  });
}

/** Sube una foto (picker) al bucket "photos" y devuelve su URL pública. */
export async function pickAndUpload(folder: string, aspect: [number, number] = [1, 1]): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.6,
    base64: true,
  });
  if (res.canceled) return null;
  const b64 = res.assets[0].base64;
  if (!b64) throw new Error('No se pudo leer la imagen');
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const path = `${folder}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

export function useSetGroupPhoto(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const url = await pickAndUpload(`g/${groupId}`);
      if (!url) return;
      const { error } = await supabase.rpc('set_group_photo', { gid: groupId, url });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

export function useMyAvatar() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['my-avatar', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('avatar_url').eq('id', session!.user.id).single();
      return (data?.avatar_url as string | null) ?? null;
    },
  });
  const change = useMutation({
    mutationFn: async () => {
      if (!session) throw new Error(NEED_LOGIN);
      const url = await pickAndUpload(`u/${session.user.id}`);
      if (!url) return;
      const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', session.user.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-avatar'] });
      qc.invalidateQueries({ queryKey: ['group-members'] });
    },
  });
  return { avatar: q.data ?? null, change };
}
