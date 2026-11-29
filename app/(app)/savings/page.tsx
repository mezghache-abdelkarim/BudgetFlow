'use client'
import { useEffect, useState } from 'react'
import {
  Plus,
  Target,
  Archive,
  CheckCircle2,
  Pencil,
  Trash2,
} from 'lucide-react'
import Modal from '@/components/ui/Modal'
import { clientJson, clientFetch } from '@/lib/client-json'
import { compareMoney } from '@/lib/client-money'
import { formatCurrency } from '@/lib/utils'
type Goal = {
  id: string
  name: string
  accountId: string
  target: string
  saved: string
  remaining: string
  available: string
  shortfall: string
  percent: number
  status: string
  deadline: string | null
  account: { name: string; currency: string }
  contributions: { id: string; amount: string; date: string; note?: string }[]
}
export default function SavingsPage() {
  const [goals, setGoals] = useState<Goal[]>([]),
    [accounts, setAccounts] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [editing, setEditing] = useState<Goal | null>(null),
    [open, setOpen] = useState(false),
    [contribute, setContribute] = useState<Goal | null>(null),
    [history, setHistory] = useState<Goal | null>(null),
    [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
      name: '',
      accountId: '',
      target: '',
      deadline: '',
    }),
    [amount, setAmount] = useState(''),
    [contributionKey, setContributionKey] = useState('')
  async function load() {
    try {
      const [g, a] = await Promise.all([
        clientFetch('/api/savings-goals'),
        clientFetch('/api/accounts'),
      ])
      if (!g.ok || !a.ok) throw new Error('Could not load savings')
      setGoals(await clientJson(g))
      setAccounts(
        (await clientJson(a)).filter((v: any) => v.type === 'SAVINGS'),
      )
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    const refresh = () => {
      load()
    }
    window.addEventListener('budgetflow:refresh', refresh)
    return () => window.removeEventListener('budgetflow:refresh', refresh)
  }, [])
  useEffect(() => {
    load()
  }, [])
  async function mutate(url: string, method: string, body?: unknown) {
    setBusy(true)
    setError('')
    try {
      const r = await clientFetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        }),
        data = await clientJson(r)
      if (!r.ok) throw new Error(data.error)
      await load()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  function edit(g: Goal | null) {
    setEditing(g)
    setForm({
      name: g?.name || '',
      accountId: g?.accountId || accounts[0]?.id || '',
      target: g ? String(g.target) : '',
      deadline: g?.deadline?.slice(0, 10) || '',
    })
    setOpen(true)
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-4 items-end">
        <div>
          <p className="eyebrow">Make room for what matters</p>
          <h1 className="font-serif text-4xl mt-1">Savings goals</h1>
          <p className="text-slate-500 mt-2 text-sm">
            Give the money in your savings accounts a purpose.
          </p>
        </div>
        <button
          className="btn-primary flex gap-2 items-center"
          onClick={() => edit(null)}
          disabled={!accounts.length}
        >
          <Plus size={17} />
          New goal
        </button>
      </div>
      {error && (
        <div role="alert" className="card p-4 text-red-600">
          {error}
          <button className="ml-3 underline" onClick={load}>
            Retry
          </button>
        </div>
      )}
      <div className="bg-brand-50 border border-brand-100 rounded-xl p-4 text-sm text-brand-700">
        Contributions allocate existing savings. Your account balance and
        financial transactions stay accurate. Transfer money into a savings
        account first when needed.
      </div>
      {loading ? (
        <div className="skeleton h-48" />
      ) : !goals.length ? (
        <div className="card p-12 text-center">
          <Target className="mx-auto text-brand-500 mb-4" size={36} />
          <h2 className="font-serif text-2xl">
            Your next milestone starts here
          </h2>
          <p className="text-slate-500 mt-2">
            {accounts.length
              ? 'Create a goal for an emergency fund, a trip, or something of your own.'
              : 'Add a savings account on the Accounts page to get started.'}
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {goals.map((g) => (
            <article
              className="card min-w-0 p-6 flex flex-col gap-4"
              key={g.id}
            >
              <div className="flex justify-between items-start">
                <div className="p-3 rounded-xl bg-brand-50 text-brand-500">
                  {g.status === 'COMPLETED' ? <CheckCircle2 /> : <Target />}
                </div>
                <span
                  className={
                    'text-xs font-semibold px-2 py-1 rounded-full ' +
                    (g.status === 'COMPLETED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600')
                  }
                >
                  {g.status.toLowerCase()}
                </span>
              </div>
              <div>
                <h2 className="font-serif text-2xl">{g.name}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {g.account.name} · {g.account.currency}
                </p>
              </div>
              <div>
                <span className="font-semibold text-2xl text-brand-500 tabular-nums">
                  {formatCurrency(g.saved, g.account.currency)}
                </span>
                <p className="text-sm text-slate-500 mt-1">
                  of {formatCurrency(g.target, g.account.currency)}
                </p>
              </div>
              <progress
                className="w-full h-2"
                aria-label={`${g.name} progress`}
                value={g.percent}
                max={100}
              />
              <div className="text-xs text-slate-500 flex justify-between">
                <span>{Math.round(g.percent)}% funded</span>
                <span>
                  {g.deadline
                    ? `${g.deadline.slice(0, 10)}${g.status === 'ACTIVE' && g.deadline.slice(0, 10) < new Date().toISOString().slice(0, 10) ? ' · overdue' : ''}`
                    : 'No deadline'}
                </span>
              </div>
              {compareMoney(g.shortfall, 0) > 0 && g.status !== 'ARCHIVED' && (
                <p
                  role="status"
                  className="text-amber-700 bg-amber-50 p-3 rounded-lg text-xs"
                >
                  This account is short{' '}
                  {formatCurrency(g.shortfall, g.account.currency)} against its
                  allocations.
                </p>
              )}
              <p className="text-xs text-slate-500">
                Available in account:{' '}
                {formatCurrency(
                  compareMoney(g.available, 0) > 0 ? g.available : '0',
                  g.account.currency,
                )}
              </p>
              <div className="flex flex-wrap gap-2 mt-auto">
                {g.status === 'ACTIVE' && (
                  <button
                    className="btn-primary flex-1 text-sm"
                    onClick={() => {
                      setAmount('')
                      setContributionKey(
                        Array.from(crypto.getRandomValues(new Uint8Array(16)))
                          .map((v) => v.toString(16).padStart(2, '0'))
                          .join(''),
                      )
                      setContribute(g)
                    }}
                  >
                    Contribute
                  </button>
                )}
                <button
                  className="btn-secondary text-sm"
                  onClick={() => setHistory(g)}
                >
                  History
                </button>
                <button
                  className="btn-secondary"
                  aria-label={`Edit ${g.name}`}
                  onClick={() => edit(g)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="btn-secondary"
                  disabled={busy}
                  aria-label={`${g.status === 'ARCHIVED' ? 'Restore' : 'Archive'} ${g.name}`}
                  onClick={() =>
                    mutate(`/api/savings-goals/${g.id}`, 'PATCH', {
                      archived: g.status !== 'ARCHIVED',
                    })
                  }
                >
                  <Archive size={14} />
                </button>
                {!g.contributions.length && (
                  <button
                    className="btn-secondary"
                    aria-label={`Delete ${g.name}`}
                    onClick={() => {
                      if (confirm('Delete this empty goal?'))
                        mutate(`/api/savings-goals/${g.id}`, 'DELETE')
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit savings goal' : 'New savings goal'}
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await mutate(
                editing
                  ? `/api/savings-goals/${editing.id}`
                  : '/api/savings-goals',
                editing ? 'PATCH' : 'POST',
                { ...form, deadline: form.deadline || null },
              )
            )
              setOpen(false)
          }}
        >
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
          <label className="label">
            Goal name
            <input
              className="input mt-1"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="label">
            Savings account
            <select
              className="input mt-1"
              required
              disabled={!!editing?.contributions.length}
              value={form.accountId}
              onChange={(e) => setForm({ ...form, accountId: e.target.value })}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Target amount
            <input
              className="input mt-1"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value })}
            />
          </label>
          <label className="label">
            Deadline (optional)
            <input
              className="input mt-1"
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </label>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Save goal'}
          </button>
        </form>
      </Modal>
      <Modal
        open={!!contribute}
        onClose={() => setContribute(null)}
        title={`Contribute to ${contribute?.name || 'goal'}`}
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await mutate(
                `/api/savings-goals/${contribute!.id}/contributions`,
                'POST',
                {
                  amount,
                  date: new Date().toISOString().slice(0, 10),
                  requestId: contributionKey,
                },
              )
            )
              setContribute(null)
          }}
        >
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
          <label className="label">
            Contribution amount
            <input
              className="input mt-1"
              required
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <button className="btn-primary w-full" disabled={busy}>
            Allocate savings
          </button>
        </form>
      </Modal>
      <Modal
        open={!!history}
        onClose={() => setHistory(null)}
        title="Contribution history"
      >
        <div className="space-y-3">
          {!history?.contributions.length && <p>No contributions yet.</p>}
          {history?.contributions.map((c) => (
            <div
              className="flex items-center justify-between gap-4 border-b pb-3"
              key={c.id}
            >
              <span>
                {c.date.slice(0, 10)}
                <br />
                {formatCurrency(c.amount, history.account.currency)}
              </span>
              <button
                className="btn-secondary text-sm"
                disabled={busy}
                onClick={async () => {
                  if (
                    confirm('Remove this allocation?') &&
                    (await mutate(
                      `/api/savings-goals/${history.id}/contributions/${c.id}`,
                      'DELETE',
                    ))
                  )
                    setHistory(null)
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}
