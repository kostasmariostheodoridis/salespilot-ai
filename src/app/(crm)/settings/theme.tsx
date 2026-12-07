'use client';

import { useState } from 'react';

const options = ['system', 'light', 'dark'] as const;
export type Theme = typeof options[number];

export function ThemeChoice({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);
  return <label className="max-w-48">Appearance<select value={theme} onChange={(event) => {
    const next = event.target.value as Theme;
    setTheme(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `salespilot-theme=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  }}>
    {options.map(option => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
  </select></label>;
}
