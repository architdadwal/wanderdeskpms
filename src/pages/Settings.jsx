import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../lib/format';
import { TEMPLATES } from '../lib/whatsapp';

export default function Settings() {
  const { current, isOwner, refresh } = useAuth();
  const p = current.property;
  const [f, setF] = useState({
    name: p.name || '', city: p.city || '', address: p.address || '', phone: p.phone || '', email: p.email || '',
    gst_number: p.gst_number || '', currency: p.currency, checkin_time: p.checkin_time?.slice(0, 5), checkout_time: p.checkout_time?.slice(0, 5),
    invoice_prefix: p.invoice_prefix || 'INV', tax_percent: p.tax_percent ?? 0, tax_label: p.tax_label || 'GST',
    whatsapp_template: p.whatsapp_template || TEMPLATES.confirm,
  });
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  if (!isOwner) return <Navigate to="/app" replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault(); setMsg(''); setErr('');
    const { error } = await supabase.from('properties').update({ ...f, tax_percent: Number(f.tax_percent || 0) }).eq('id', p.id);
    if (error) return setErr(friendlyError(error));
    setMsg('Settings saved.'); refresh();
  };

  return (
    <div className="page narrow-page">
      <h1>Property settings</h1>
      <form className="form-grid panel" onSubmit={save}>
        <label className="span2">Property name<input required value={f.name} onChange={set('name')} /></label>
        <label>City or town<input value={f.city} onChange={set('city')} /></label>
        <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
        <label className="span2">Address<textarea rows="2" value={f.address} onChange={set('address')} /></label>
        <label>Email<input type="email" value={f.email} onChange={set('email')} /></label>
        <label>GST number<input value={f.gst_number} onChange={set('gst_number')} /></label>
        <label>Check-in time<input type="time" value={f.checkin_time} onChange={set('checkin_time')} /></label>
        <label>Check-out time<input type="time" value={f.checkout_time} onChange={set('checkout_time')} /></label>
        <label>Currency
          <select value={f.currency} onChange={set('currency')}>
            {['INR', 'USD', 'EUR', 'GBP', 'NPR', 'LKR', 'THB', 'AED'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="muted small">Plan: <b>{p.plan}</b> · up to {p.max_rooms} rooms</div>
        <h3 className="span2 form-section">Invoices</h3>
        <label>Invoice number prefix<input value={f.invoice_prefix} onChange={set('invoice_prefix')} maxLength={8} /></label>
        <label>Tax name<input value={f.tax_label} onChange={set('tax_label')} placeholder="GST" /></label>
        <label>Tax included in prices (%)<input type="number" min="0" max="40" step="0.5" value={f.tax_percent} onChange={set('tax_percent')} /></label>
        <p className="muted small">Set 0 if you're not GST registered. Invoices split GST into CGST and SGST. Confirm the right rate with your accountant.</p>
        <h3 className="span2 form-section">WhatsApp confirmation message</h3>
        <label className="span2">Message<textarea rows="10" value={f.whatsapp_template} onChange={set('whatsapp_template')} /></label>
        <p className="muted small span2">You can use {'{guest} {property} {room} {check_in} {check_out} {checkin_time} {checkout_time} {nights} {total} {paid} {balance} {ref}'}. <button type="button" className="link-btn" onClick={() => setF({ ...f, whatsapp_template: TEMPLATES.confirm })}>Reset to default</button></p>
        {msg && <p className="ok span2">{msg}</p>}
        {err && <p className="err span2">{err}</p>}
        <button className="btn primary span2">Save settings</button>
      </form>
    </div>
  );
}
