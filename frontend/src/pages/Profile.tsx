import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { accountsAreLocal, useAuth } from '../auth';
import { useLive } from '../ws';
import { useToast } from '../components/Toasts';

function initialsOf(value: string): string {
  const parts = value
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

function shortDate(value: number | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Profile() {
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const busy = useAuth((s) => s.busy);
  const error = useAuth((s) => s.error);
  const logout = useAuth((s) => s.logout);
  const updateDisplayName = useAuth((s) => s.updateDisplayName);
  const changePassword = useAuth((s) => s.changePassword);
  const switchProfile = useAuth((s) => s.switchProfile);
  const deleteProfile = useAuth((s) => s.deleteProfile);
  const listProfiles = useAuth((s) => s.listProfiles);
  const setError = useAuth((s) => s.setError);
  const watchlist = useLive((s) => s.watchlist);
  const portfolio = useLive((s) => s.portfolio);
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.displayName ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [switchTarget, setSwitchTarget] = useState<number | null>(null);
  const [switchPassword, setSwitchPassword] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    setName(user?.displayName ?? '');
  }, [user?.displayName]);

  const localMode = accountsAreLocal || (typeof token === 'string' && token.startsWith('local.'));
  const profiles = localMode ? listProfiles() : [];

  if (!user) {
    return (
      <div style={{ maxWidth: 720, margin: '32px auto' }}>
        <h1 style={{ marginBottom: 4 }}>Profile</h1>
        <p className="muted" style={{ marginBottom: 20, fontSize: 13 }}>
          Log in or create a profile to keep your own watchlist and portfolio.
        </p>
        <div className="panel reveal">
          <p className="muted" style={{ lineHeight: 1.6, marginBottom: 14 }}>
            You are browsing as a guest. Your watchlist and portfolio are still saved on this device, and each profile
            gets its own separate lists.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link className="btn primary" to="/login?next=/profile">
              Log in
            </Link>
            <Link className="btn" to="/signup?next=/profile">
              Create profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const ok = await updateDisplayName(name);
    if (ok) toast('Display name updated', 'ok');
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    const ok = await changePassword(currentPassword, newPassword);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password updated', 'ok');
    }
  };

  const doSwitch = async (event: React.FormEvent, id: number, label: string) => {
    event.preventDefault();
    setError(null);
    const ok = await switchProfile(id, switchPassword);
    if (ok) {
      setSwitchTarget(null);
      setSwitchPassword('');
      toast(`Switched to ${label}`, 'ok');
    }
  };

  const doDelete = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const ok = await deleteProfile(deletePassword);
    if (ok) {
      toast('Profile deleted from this device', 'ok');
      navigate('/');
    }
  };

  return (
    <div style={{ maxWidth: 860, margin: '24px auto' }}>
      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <span
            className="profile-initials"
            aria-hidden="true"
            style={{ width: 56, height: 56, fontSize: 20, display: 'grid', placeItems: 'center' }}
          >
            {initialsOf(user.displayName || user.email)}
          </span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1 style={{ margin: 0, fontSize: 28 }}>{user.displayName}</h1>
            <div className="muted" style={{ fontSize: 13 }}>
              {user.email}
            </div>
            <div className="hint" style={{ marginTop: 4 }}>
              {localMode ? 'Device profile — stored in this browser only' : 'Synced profile'}
            </div>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            Log out
          </button>
        </div>
      </div>

      <div className="grid-d" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="k">Watchlist</div>
          <div className="v">{watchlist.length} stocks</div>
        </div>
        <div className="stat">
          <div className="k">Portfolio</div>
          <div className="v">
            {portfolio.length} {portfolio.length === 1 ? 'holding' : 'holdings'}
          </div>
        </div>
        <div className="stat">
          <div className="k">Joined</div>
          <div className="v" style={{ fontSize: 13 }}>
            {shortDate(user.createdAt)}
          </div>
        </div>
        <div className="stat">
          <div className="k">Last login</div>
          <div className="v" style={{ fontSize: 13 }}>
            {shortDate(user.lastLoginAt)}
          </div>
        </div>
        <div className="stat">
          <div className="k">Account mode</div>
          <div className="v" style={{ fontSize: 13 }}>
            {localMode ? 'This device' : 'Synced'}
          </div>
        </div>
      </div>

      {error && (
        <div className="panel" role="alert" style={{ marginBottom: 16, borderColor: 'var(--down)' }}>
          <span className="down" style={{ fontSize: 13 }}>
            {error}
          </span>
        </div>
      )}

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Display name</h3>
          <span className="hint">Shown in the top bar and on this page</span>
        </div>
        <form onSubmit={saveName} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="input"
            type="text"
            aria-label="Display name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            style={{ flex: 1, minWidth: 200 }}
            required
          />
          <button className="btn primary" disabled={busy || name.trim() === user.displayName}>
            Save name
          </button>
        </form>
      </div>

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Password</h3>
          <span className="hint">{localMode ? 'Change the password for this device profile' : 'Managed by your account provider'}</span>
        </div>
        {localMode ? (
          <form onSubmit={savePassword} style={{ display: 'grid', gap: 10, maxWidth: 460 }}>
            <label>
              Current password
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </label>
            <label>
              New password <span className="dim">(8+ characters)</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                required
              />
            </label>
            <label>
              Confirm new password
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
              />
            </label>
            <div>
              <button className="btn primary" disabled={busy}>
                Update password
              </button>
            </div>
          </form>
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>
            Password changes for synced accounts are handled by the sign-in provider.
          </p>
        )}
      </div>

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Kite CLI</h3>
          <Link className="hint" to="/kite-cli">
            Open Kite CLI
          </Link>
        </div>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 10 }}>
          Type commands or switch workspaces for quotes, option chains, charts, paper trading, portfolio, GTT orders,
          alerts, SIPs and IPO bids. Paper orders stay in this browser; no broker login is needed.
        </p>
        <Link className="btn" to="/kite-cli">
          Open Kite CLI
        </Link>
      </div>

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Verify breakouts</h3>
          <Link className="hint" to="/profile/verify-breakouts">
            Open Verify breakouts
          </Link>
        </div>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 10 }}>
          Recheck stored Correction &amp; breakout predictions: when each stock was flagged, the values at prediction
          time, whether it actually broke out, and what happened next.
        </p>
        <Link className="btn" to="/profile/verify-breakouts">
          Open Verify breakouts
        </Link>
      </div>

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Your portfolio</h3>
          <Link className="hint" to="/portfolio">
            Open portfolio
          </Link>
        </div>
        {portfolio.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {portfolio.map((holding) => (
              <Link
                key={holding.symbol}
                className="btn"
                style={{ padding: '4px 10px', fontSize: 12 }}
                to={`/stock/${holding.symbol}`}
              >
                {holding.symbol} · {holding.quantity}
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>
            No holdings yet. Add the stocks you already own on the portfolio page — they stay with this profile.
          </p>
        )}
      </div>

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <h3>Your watchlist</h3>
          <Link className="hint" to="/watchlist">
            Open watchlist →
          </Link>
        </div>
        {watchlist.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {watchlist.map((symbol) => (
              <Link key={symbol} className="btn" style={{ padding: '4px 10px', fontSize: 12 }} to={`/stock/${symbol}`}>
                {symbol}
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>
            No stocks yet. Add names from the screener or any stock page — they stay with this profile.
          </p>
        )}
      </div>

      {localMode && (
        <div className="panel reveal" id="profiles" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <h3>Profiles on this device</h3>
            <span className="hint">Each profile keeps its own watchlist and portfolio</span>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {profiles.map((profile) => {
              const current = profile.id === user.id;
              return (
                <div
                  key={profile.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    padding: '8px 10px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <span className="profile-initials" aria-hidden="true">
                    {initialsOf(profile.displayName || profile.email)}
                  </span>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div style={{ fontWeight: 700 }}>{profile.displayName}</div>
                    <div className="hint">{profile.email}</div>
                  </div>
                  {current ? (
                    <span className="hint">Current</span>
                  ) : switchTarget === profile.id ? (
                    <form
                      onSubmit={(event) => doSwitch(event, profile.id, profile.displayName)}
                      style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
                    >
                      <input
                        className="input"
                        type="password"
                        aria-label={`Password for ${profile.displayName}`}
                        placeholder="Password"
                        value={switchPassword}
                        onChange={(event) => setSwitchPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                        style={{ width: 170 }}
                      />
                      <button className="btn primary" disabled={busy}>
                        Switch
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setSwitchTarget(null);
                          setSwitchPassword('');
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setSwitchTarget(profile.id);
                        setSwitchPassword('');
                        setError(null);
                      }}
                    >
                      Switch
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {localMode && (
        <div className="panel reveal" style={{ borderColor: 'var(--line)' }}>
          <div className="panel-title">
            <h3>Delete device profile</h3>
            <span className="hint">Removes this profile, its watchlist and portfolio from this browser</span>
          </div>
          {deleteOpen ? (
            <form onSubmit={doDelete} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                type="password"
                aria-label="Password to confirm deletion"
                placeholder="Confirm your password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                autoComplete="current-password"
                required
                style={{ width: 210 }}
              />
              <button className="btn" style={{ color: 'var(--down)' }} disabled={busy}>
                Delete permanently
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDeleteOpen(false);
                  setDeletePassword('');
                }}
              >
                Cancel
              </button>
            </form>
          ) : (
            <button type="button" className="btn" onClick={() => setDeleteOpen(true)}>
              Delete this profile…
            </button>
          )}
        </div>
      )}
    </div>
  );
}
