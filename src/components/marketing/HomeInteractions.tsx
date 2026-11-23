'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { serviceOptions } from '@/services/service-options';
import styles from '@/app/home.module.css';

const navigation = [['Capabilities', '#capabilities'], ['Our work', '#projects'], ['About us', '#about'], ['Client stories', '#testimonials']];
export function HomeNavigation() {
  const [open, setOpen] = useState(false);
  return <header className={styles.header}><div className={`${styles.container} ${styles.headerInner}`}><Link href="/" className={styles.brand} aria-label="Daksina Techno Fab home"><Image src="/branding/logo.svg" width={64} height={64} alt="" /><span>DAKSINA<strong>TECHNO FAB</strong></span></Link><nav className={styles.desktopNav} aria-label="Main navigation">{navigation.map(([name, href]) => <a key={href} href={href}>{name}</a>)}</nav><div className={styles.headerActions}><Link className={styles.loginLink} href="/login">Portal login <ArrowUpRight size={14} /></Link><HomeModeToggle /><a className={styles.headerCta} href="#contact">Let’s talk <ArrowUpRight size={16} /></a><button className={styles.menuButton} onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="mobile-home-nav">{open ? <X /> : <Menu />}</button></div></div>{open && <nav id="mobile-home-nav" className={styles.mobileNav} aria-label="Mobile navigation">{[...navigation, ['Discuss a project', '#contact'], ['Client & team login', '/login']].map(([name, href]) => <a key={href} href={href} onClick={() => setOpen(false)}>{name}<ArrowUpRight size={16} /></a>)}</nav>}</header>;
}

function HomeModeToggle() {
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const root = document.getElementById('home-root');
    if (!root) return;
    const saved = window.self === window.top ? localStorage.getItem('daksina-home-mode') : null;
    const next = saved === 'light' || saved === 'dark' ? saved : root.dataset.mode === 'dark' ? 'dark' : 'light';
    root.dataset.mode = next; setMode(next); setReady(true);
  }, []);
  return <button type="button" className={styles.themeToggle} aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} onClick={() => {
    const root = document.getElementById('home-root');
    const next = (root?.dataset.mode || mode) === 'light' ? 'dark' : 'light';
    if (root) root.dataset.mode = next;
    localStorage.setItem('daksina-home-mode', next); setMode(next);
  }}>{ready && mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>;
}
export function ProjectEnquiry() {
  const key = useRef('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  async function prepare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (!key.current) key.current = crypto.randomUUID();
    setSending(true); setError(''); setReference('');
    try {
      const response = await fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, submissionKey: key.current }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not send your enquiry.');
      setReference(data.reference); form.reset(); key.current = '';
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to connect. Please try again.'); }
    finally { setSending(false); }
  }
  return <div className={styles.enquiryCard}><span className={styles.smallCaps}>START A CONVERSATION</span><h3>Tell us about your project.</h3><p className={styles.formIntro}>A few details help us understand what you need.</p><form onSubmit={prepare} className={styles.enquiryForm}><div className={styles.formRow}><label htmlFor="enquiry-name">Your name<input id="enquiry-name" name="name" autoComplete="name" placeholder="Full name" required minLength={2} maxLength={100} /></label><label htmlFor="enquiry-company">Company<input id="enquiry-company" name="company" autoComplete="organization" placeholder="Company name" required minLength={2} maxLength={120} /></label></div><label htmlFor="enquiry-email">Work email<input id="enquiry-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required maxLength={254} /></label><label htmlFor="enquiry-service">How can we help?<select id="enquiry-service" name="service" defaultValue="" required><option value="" disabled>Select your requirement</option>{Object.values(serviceOptions).map(service => <option key={service}>{service}</option>)}</select></label><label htmlFor="enquiry-message">Project brief<textarea id="enquiry-message" name="message" placeholder="Project location, scope and expected timeline…" rows={3} required minLength={10} maxLength={1500} /></label><div hidden aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>{error && <p role="alert">{error}</p>}<button className={styles.primaryButton} type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send project enquiry'} <ArrowUpRight size={18} /></button><p className={styles.formNote}>Your details are stored for our team to respond to this enquiry. Please do not include identity documents or sensitive personal information.</p></form>{reference && <div className={styles.draftResult} role="status"><strong>Thank you. Your enquiry has been received.</strong><p>Our team will review your requirements and contact you by email.</p><p>Reference: {reference}</p></div>}</div>;
}
