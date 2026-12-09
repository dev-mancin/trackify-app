import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type AuthCtx = {
  ready: boolean;
  session: Session | null;
  demo: boolean;
  signedIn: boolean;
  displayName: string;
  enterDemo: () => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsCode: boolean }>;
  /** Intenta entrar con las credenciales pendientes; true cuando el correo ya fue confirmado. */
  checkConfirmed: () => Promise<boolean>;
  pendingEmail: string | null;
  resendCode: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Envía un código de 6 dígitos al correo para restablecer la contraseña. */
  recover: (email: string) => Promise<string | null>;
  /** Valida el código y fija la nueva contraseña (queda con la sesión iniciada). */
  resetWithCode: (email: string, code: string, password: string) => Promise<string | null>;
  /** Borra la cuenta y todos sus datos (función de la base) y cierra la sesión. */
  deleteAccount: () => Promise<string | null>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  const pending = useRef<{ email: string; password: string } | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      ready,
      session,
      demo,
      signedIn: Boolean(session) || demo,
      displayName:
        (session?.user.user_metadata?.display_name as string | undefined) ??
        session?.user.email?.split('@')[0] ??
        'Invitado',
      enterDemo: () => setDemo(true),
      signIn: async (email, password) => {
        if (!isSupabaseConfigured) return 'Supabase aún no está configurado (falta el archivo .env).';
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error && /email not confirmed/i.test(error.message)) {
          pending.current = { email: email.trim(), password };
          setPendingEmail(email.trim());
        }
        return error ? traducir(error.message) : null;
      },
      signUp: async (name, email, password) => {
        if (!isSupabaseConfigured) return { error: 'Supabase aún no está configurado (falta el archivo .env).', needsCode: false };
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (error) return { error: traducir(error.message), needsCode: false };
        // Sin sesión = el proyecto exige confirmar el correo.
        if (!data.session) {
          pending.current = { email: email.trim(), password };
          setPendingEmail(email.trim());
        }
        return { error: null, needsCode: !data.session };
      },
      pendingEmail,
      checkConfirmed: async () => {
        const p = pending.current;
        if (!p) return false;
        const { error } = await supabase.auth.signInWithPassword(p);
        if (error) return false;
        pending.current = null; // onAuthStateChange abre la app
        setPendingEmail(null);
        return true;
      },
      resendCode: async (email) => {
        const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
        return error ? traducir(error.message) : null;
      },
      recover: async (email) => {
        if (!isSupabaseConfigured) return 'Supabase aún no está configurado (falta el archivo .env).';
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        return error ? traducir(error.message) : null;
      },
      resetWithCode: async (email, code, password) => {
        const v = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
        if (v.error) return traducir(v.error.message);
        const u = await supabase.auth.updateUser({ password });
        return u.error ? traducir(u.error.message) : null;
      },
      deleteAccount: async () => {
        const { error } = await supabase.rpc('delete_my_account');
        if (error) return error.message;
        setDemo(false);
        await supabase.auth.signOut();
        return null;
      },
      signOut: async () => {
        setDemo(false);
        if (isSupabaseConfigured) await supabase.auth.signOut();
      },
    }),
    [ready, session, demo, pendingEmail],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth fuera de AuthProvider');
  return ctx;
}

function traducir(msg: string) {
  if (/invalid login/i.test(msg)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(msg)) return 'Ese correo ya tiene una cuenta.';
  if (/password should be at least/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/email not confirmed/i.test(msg)) return 'EMAIL_NOT_CONFIRMED';
  if (/token has expired|invalid/i.test(msg)) return 'El código es incorrecto o venció. Pide uno nuevo.';
  if (/rate limit|security purposes/i.test(msg)) return 'Espera un momento antes de pedir otro código.';
  return msg;
}
