import { useState, type FormEvent } from 'react';
import { API_BASE } from '../services/api';
import type { User } from '../types';

type Props = {
  user: User;
  token: string;
  update: (user: User) => void;
  t: (en: string, id: string) => string;
};

export function Profile({ user, token, update, t }: Props) {
  const [name, setName] = useState(user.username);
  const [avatar, setAvatar] = useState(user.avatar_url || '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(API_BASE + '/profile', {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name.trim(), avatar_url: avatar.trim() }),
      });
      if (!response.ok) throw new Error();
      const next: User = await response.json();
      if (token !== localStorage.getItem('vynza_token')) return;
      update(next);
      setStatus(t('Saved', 'Tersimpan'));
    } catch {
      setStatus(t('Check the name and photo URL', 'Periksa nama dan URL foto'));
    } finally { setBusy(false); }
  }
  return <form className="profile-form" onSubmit={submit}>
    <label>{t('Username','Nama pengguna')}
      <input required minLength={2} maxLength={50} value={name} onChange={e => setName(e.target.value)} />
    </label>
    <label>{t('Profile photo (HTTPS)','Foto profil (HTTPS)')}
      <input type="url" pattern="https://.*" maxLength={2048} value={avatar} onChange={e => setAvatar(e.target.value)} />
    </label>
    <button disabled={busy}>{t('Save profile','Simpan profil')}</button>
    <span role="status">{status}</span>
  </form>;
}
