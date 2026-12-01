import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiArrowUpRight, FiLock } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import './AuthPages.css';

function AuthFrame({ children, eyebrow, title, description }) {
  return (
    <main className="auth-page">
      <section className="auth-visual">
        <img src="https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=1400&q=80" alt="Urban road corridor at dusk" />
        <Link className="auth-back" to="/"><FiArrowLeft /> Back to home</Link>
        <div className="auth-visual-copy"><span>SMART TRAFFIC · BENGALURU</span><strong>Evidence from the road, recorded by people.</strong><p>Each analysis stays linked to its video and recording time.</p></div>
      </section>
      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <Link className="auth-small-brand" to="/"><span>ST</span> Smart Traffic</Link>
          <p className="auth-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="auth-description">{description}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

export function LoginPage() {
  const { role = 'user' } = useParams();
  const isAdmin = role === 'admin';
  const { login } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(isAdmin ? 'admin' : 'user', values);
      navigate(`/${user.role}/dashboard`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not sign in. Check that the backend and MongoDB are running.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow={isAdmin ? 'ADMIN ACCESS' : 'USER ACCESS'} title={isAdmin ? 'Admin sign in' : 'Welcome back'} description={isAdmin ? 'Authorized administrators can upload and review recorded traffic videos.' : 'Sign in to review saved traffic analyses and route estimates.'}>
      <form className="auth-form" onSubmit={submit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label className="field"><span>Email address</span><input type="email" autoComplete="username" required maxLength="254" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete={isAdmin ? 'current-password' : 'current-password'} required minLength="8" value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} /></label>
        <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <FiArrowUpRight /></button>
      </form>
      {!isAdmin ? <p className="auth-switch">New to the system? <Link to="/register">Create a User account</Link></p> : <p className="auth-switch">Admin accounts are provisioned separately. <Link to="/login/user">User sign in</Link></p>}
      <p className="auth-security"><FiLock /> Protected access · Role checked by the server</p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (values.password !== values.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const user = await register({ name: values.name, email: values.email, password: values.password });
      navigate(`/${user.role}/dashboard`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not create an account. Check that the backend and MongoDB are running.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="USER REGISTRATION" title="Create your account" description="New registrations are assigned the User role automatically.">
      <form className="auth-form" onSubmit={submit}>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label className="field"><span>Full name</span><input autoComplete="name" required maxLength="100" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} /></label>
        <label className="field"><span>Email address</span><input type="email" autoComplete="email" required maxLength="254" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} /></label>
        <label className="field"><span>Confirm password</span><input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={values.confirm} onChange={(event) => setValues({ ...values, confirm: event.target.value })} /></label>
        <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create User account'} <FiArrowUpRight /></button>
      </form>
      <p className="auth-switch">Already registered? <Link to="/login/user">Sign in</Link></p>
      <p className="auth-security"><FiLock /> Passwords are hashed by the backend</p>
    </AuthFrame>
  );
}
