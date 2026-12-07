'use client';

import { useActionState } from 'react';
import { Zap } from 'lucide-react';
import { login } from './actions';

export default function Login() {
  const [message, action, pending] = useActionState(login, '');
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <form action={action} className="panel grid w-full max-w-sm gap-5 p-8">
        <Zap className="text-indigo-500" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">Sign in to SalesPilot AI</h1>
        <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
        {message && <p role="alert" className="text-rose-500">{message}</p>}
        <button className="primary" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
