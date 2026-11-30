'use client'

import { clientJson, clientFetch } from '@/lib/client-json'

import { useEffect, useState } from 'react'
import { Plus, Search, Download } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import TransactionTable from '@/components/transactions/TransactionTable'
import Modal from '@/components/ui/Modal'
import TransactionForm from '@/components/transactions/TransactionForm'

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<any[]>([])
  const [editing, setEditing] = useState<any>(null)
  const [error, setError] = useState('')
  const [totals, setTotals] = useState<
    Record<string, { income: number; expenses: number }>
  >({})
  const [total, setTotal] = useState(0)
  const [accounts, setAccounts] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [filters, setFilters] = useState({
    accountId: '',
    month: '',
    type: '',
    search: '',
  })
  const [offset, setOffset] = useState(0)
  const LIMIT = 50

  async function fetchData() {
    const params = new URLSearchParams()
    if (filters.accountId) params.set('accountId', filters.accountId)
    if (filters.month) params.set('month', filters.month)
    if (filters.search) params.set('search', filters.search)
    if (filters.type) params.set('type', filters.type)
    params.set('limit', LIMIT.toString())
    params.set('offset', offset.toString())

    const [txRes, catRes, accRes] = await Promise.all([
      clientFetch(`/api/transactions?${params}`),
      clientFetch('/api/categories'),
      clientFetch('/api/accounts'),
    ])

    if (txRes.ok) {
      const data = await clientJson(txRes)
      setTransactions(data.transactions)
      setTotal(data.total)
      setTotals(data.totals)
      setError('')
    } else setError('Could not load transactions. Please retry.')
    if (catRes.ok) setCategories(await clientJson(catRes))
    if (accRes.ok) setAccounts(await clientJson(accRes))
    setLoading(false)
  }

  useEffect(() => {
    const refresh = () => {
      fetchData()
    }
    window.addEventListener('budgetflow:refresh', refresh)
    return () => window.removeEventListener('budgetflow:refresh', refresh)
  }, [])
  useEffect(() => {
    fetchData()
  }, [filters, offset])

  async function handleDelete(id: string) {
    if (!confirm('Delete this transaction?')) return
    const result = await clientFetch(`/api/transactions/${id}`, {
      method: 'DELETE',
    })
    if (!result.ok) {
      const data = await clientJson(result)
      alert(data.error || 'Delete failed')
      return
    }
    fetchData()
  }

  const filtered = transactions

  // Month options (last 24 months)
  const monthOptions: string[] = []
  const now = new Date()
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    monthOptions.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    )
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[2rem] leading-tight font-normal text-slate-900">
            Transactions
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {total} total transactions
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              const params = new URLSearchParams()
              if (filters.accountId) params.set('accountId', filters.accountId)
              if (filters.month) params.set('month', filters.month)
              if (filters.search) params.set('search', filters.search)
              if (filters.type) params.set('type', filters.type)
              window.location.href = `/api/export?${params}`
            }}
            className="btn-secondary flex items-center gap-2 text-sm"
            title="Export to CSV"
          >
            <Download size={15} />
            Export
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="btn-primary flex items-center gap-2 text-sm"
          >
            <Plus size={15} />
            Add Transaction
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="card p-4 text-red-600">
          {error}
          <button className="ml-2 underline" onClick={fetchData}>
            Retry
          </button>
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(totals).map(([currency, t]) => (
          <div className="card p-4" key={currency}>
            <p className="eyebrow">{currency} · all matching transactions</p>
            <p className="text-emerald-700 mt-2">
              Income {formatCurrency(t.income, currency)}
            </p>
            <p className="text-red-500">
              Expenses {formatCurrency(t.expenses, currency)}
            </p>
          </div>
        ))}
      </div>
      {/* Summary bar */}
      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            placeholder="Search transactions..."
            value={filters.search}
            onChange={(e) => {
              setFilters((f) => ({ ...f, search: e.target.value }))
              setOffset(0)
            }}
            className="input pl-9"
          />
        </div>

        <select
          value={filters.accountId}
          onChange={(e) => {
            setFilters((f) => ({ ...f, accountId: e.target.value }))
            setOffset(0)
          }}
          className="input w-auto"
        >
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={filters.month}
          onChange={(e) => {
            setFilters((f) => ({ ...f, month: e.target.value }))
            setOffset(0)
          }}
          className="input w-auto"
        >
          <option value="">All months</option>
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={filters.type}
          onChange={(e) => {
            setFilters((f) => ({ ...f, type: e.target.value }))
            setOffset(0)
          }}
          className="input w-auto"
        >
          <option value="">All types</option>
          <option value="INCOME">Income</option>
          <option value="EXPENSE">Expense</option>
          <option value="TRANSFER">Transfer</option>
        </select>

        {(filters.accountId ||
          filters.month ||
          filters.type ||
          filters.search) && (
          <button
            onClick={() => {
              setFilters({ accountId: '', month: '', type: '', search: '' })
              setOffset(0)
            }}
            className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="card p-5">
        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-xl" />
            ))}
          </div>
        ) : (
          <TransactionTable
            transactions={filtered}
            showAccount
            onDelete={handleDelete}
            onEdit={setEditing}
          />
        )}

        {/* Pagination */}
        {total > LIMIT && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-rule">
            <p className="text-slate-400 text-sm">
              {offset + 1}–{Math.min(offset + LIMIT, total)} of {total}
            </p>
            <div className="flex gap-2">
              <button
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}
                className="btn-secondary text-sm"
              >
                Previous
              </button>
              <button
                disabled={offset + LIMIT >= total}
                onClick={() => setOffset((o) => o + LIMIT)}
                className="btn-secondary text-sm"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit transaction"
      >
        <TransactionForm
          initial={editing}
          accounts={accounts}
          categories={categories}
          onSuccess={() => {
            setEditing(null)
            fetchData()
          }}
          onCancel={() => setEditing(null)}
        />
      </Modal>
      {/* Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Add Transaction"
        size="md"
      >
        <TransactionForm
          accounts={accounts}
          categories={categories}
          onSuccess={() => {
            setShowAdd(false)
            fetchData()
          }}
          onCancel={() => setShowAdd(false)}
        />
      </Modal>
    </div>
  )
}
