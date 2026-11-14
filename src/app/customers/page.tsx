'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Building2,
  PlusCircle,
  Search,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Briefcase,
} from 'lucide-react';

export default function CustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [newCust, setNewCust] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    billingAddress: '',
    siteAddress: '',
    createPortalAccount: true,
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{ username: string; temporaryPassword: string } | null>(null);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/customers');
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCust),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create customer.');
      } else {
        setCreatedCredentials(data.credentials || null);
        setShowAddModal(false);
        setNewCust({
          businessName: '',
          contactPerson: '',
          phone: '',
          email: '',
          gstin: '',
          billingAddress: '',
          siteAddress: '',
          createPortalAccount: true,
        });
        fetchCustomers();
      }
    } catch {
      setErrorMsg('Network connection failed.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = customers.filter(
    (c) =>
      c.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.customerCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.contactPerson.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Corporate Clients & Customers</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Daksina Techno Fab • Customer master data, GSTIN identifiers, and contract associations
            </p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Register Customer</span>
          </button>
        </div>

        {createdCredentials && <div className="rounded-xl border border-indigo-300 bg-indigo-50 p-4 text-sm text-indigo-950"><div className="flex justify-between gap-4"><div><p className="font-black">Customer portal account created — copy credentials now</p><p className="mt-2">Username: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.username}</code></p><p className="mt-2">Temporary password: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.temporaryPassword}</code></p><p className="mt-2 text-xs">Send privately. The customer should change it after first sign-in.</p></div><button onClick={() => setCreatedCredentials(null)} className="font-bold">Dismiss</button></div></div>}

        {/* Search */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Customer Code, Corporate Name, or Contact Person..."
              className="w-full rounded-lg border border-zinc-300 py-2 pl-10 pr-4 text-sm focus:border-[#BC2229] focus:outline-none"
            />
          </div>
        </div>

        {/* Customers Grid */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
            No customers found. Click "Register Customer" to add your first commercial client.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div className="p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="rounded bg-zinc-100 px-2.5 py-0.5 text-xs font-mono font-bold text-[#BC2229]">
                        {c.customerCode}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-[#424143] leading-snug">
                        {c.businessName}
                      </h3>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 uppercase">
                      {c.status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3 text-xs text-zinc-600">
                    <p className="font-semibold text-zinc-800">Contact: {c.contactPerson}</p>
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{c.phone}</span>
                    </p>
                    {c.email && (
                      <p className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-zinc-400" />
                        <span>{c.email}</span>
                      </p>
                    )}
                    {c.gstin && (
                      <p className="font-mono text-zinc-700">
                        GSTIN: <span className="font-bold text-[#BC2229]">{c.gstin}</span>
                      </p>
                    )}
                    <p className="flex items-start gap-2 text-zinc-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400 mt-0.5" />
                      <span className="line-clamp-2">{c.billingAddress}</span>
                    </p>
                  </div>
                </div>

                <div className="border-t border-zinc-100 bg-zinc-50 px-6 py-3 text-xs text-zinc-400 flex items-center justify-between">
                  <span>8-Year Archival Record</span>
                  <span className="font-semibold text-zinc-600">Active Commercial Terms</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
              <h3 className="text-lg font-bold text-[#424143]">Register Corporate Customer</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Customer details will be reused across project budgets, tax invoices, and receipts.
              </p>

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreateCustomer} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Company / Business Name *</label>
                  <input
                    type="text"
                    required
                    value={newCust.businessName}
                    onChange={(e) => setNewCust({ ...newCust, businessName: e.target.value })}
                    placeholder="e.g. Larsen & Toubro Heavy Engineering Ltd"
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Contact Person *</label>
                    <input
                      type="text"
                      required
                      value={newCust.contactPerson}
                      onChange={(e) => setNewCust({ ...newCust, contactPerson: e.target.value })}
                      placeholder="e.g. R. Subramanian"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Phone *</label>
                    <input
                      type="text"
                      required
                      value={newCust.phone}
                      onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
                      placeholder="+91 44 2200 1122"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={newCust.email}
                      onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
                      placeholder="procurement@client.com"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">GSTIN Number</label>
                    <input
                      type="text"
                      value={newCust.gstin}
                      onChange={(e) => setNewCust({ ...newCust, gstin: e.target.value })}
                      placeholder="33AABCL1234C1Z5"
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Billing Address *</label>
                  <textarea
                    rows={2}
                    required
                    value={newCust.billingAddress}
                    onChange={(e) => setNewCust({ ...newCust, billingAddress: e.target.value })}
                    placeholder="Registered corporate tax invoice address..."
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Site / Delivery Address</label>
                  <textarea
                    rows={2}
                    value={newCust.siteAddress}
                    onChange={(e) => setNewCust({ ...newCust, siteAddress: e.target.value })}
                    placeholder="Physical fabrication yard or project site..."
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 font-semibold text-indigo-950">
                  <input type="checkbox" checked={newCust.createPortalAccount} onChange={(e) => setNewCust({ ...newCust, createPortalAccount: e.target.checked })} />
                  Create a read-only customer portal account for project progress
                </label>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {saving ? 'Registering...' : 'Register Customer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
