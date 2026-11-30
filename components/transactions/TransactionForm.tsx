'use client'

import { clientJson, clientFetch } from '@/lib/client-json'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { absMoney } from '@/lib/client-money'
import { formatCurrency } from '@/lib/utils'

interface Account {
  id: string
  name: string
  currency: string
  color: string
}

interface Category {
  id: string
  name: string
  color: string
  icon?: string
}

interface TransactionFormProps {
  accounts: Account[]
  categories: Category[]
  defaultAccountId?: string
  defaultType?: 'INCOME' | 'EXPENSE' | 'TRANSFER'
  initial?: any
  onSuccess: () => void
  onCancel: () => void
}

export default function TransactionForm({
  accounts,
  categories,
  defaultAccountId,
  defaultType = 'EXPENSE',
  onSuccess,
  onCancel,
  initial,
}: TransactionFormProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    accountId: initial?.accountId || defaultAccountId || accounts[0]?.id || '',
    date: initial?.date?.slice(0, 10) || format(new Date(), 'yyyy-MM-dd'),
    description: initial?.description || '',
    amount: initial ? absMoney(initial.amount) : '',
    receivedAmount: '',
    type: (initial?.type || defaultType) as 'INCOME' | 'EXPENSE' | 'TRANSFER',
    categoryId: initial?.categoryId || '',
    transferToId: initial?.transferToId || '',
    notes: initial?.notes || '',
  })

  useEffect(() => {
    if (!form.accountId && accounts[0])
      setForm((f) => ({ ...f, accountId: defaultAccountId || accounts[0].id }))
  }, [accounts, defaultAccountId, form.accountId])

  const selectedAccount = accounts.find((a) => a.id === form.accountId)

  const typeColors = {
    EXPENSE: 'bg-red-50 text-red-700 border-red-200',
    INCOME: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    TRANSFER: 'bg-blue-50 text-blue-700 border-blue-200',
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.accountId || !form.description || !form.amount) {
      setError('Please fill in all required fields')
      return
    }

    setError('')
    setLoading(true)

    try {
      const res = await clientFetch(
        initial ? `/api/transactions/${initial.id}` : '/api/transactions',
        {
          method: initial ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            amount: form.amount,
            receivedAmount: form.receivedAmount || undefined,
            categoryId: form.categoryId || null,
            transferToId:
              form.type === 'TRANSFER' ? form.transferToId || null : null,
          }),
        },
      )

      if (!res.ok) {
        const data = await clientJson(res)
        setError(data.error || 'Failed to create transaction')
        return
      }

      onSuccess()
    } catch {
      setError('Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Type selector */}
      <div>
        <label className="label">Transaction type</label>
        <div className="grid grid-cols-3 gap-2">
          {(['EXPENSE', 'INCOME', 'TRANSFER'] as const).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={form.type === type}
              onClick={() => setForm((f) => ({ ...f, type }))}
              className={`py-2 px-3 rounded-xl text-sm font-medium border transition-all ${
                form.type === type
                  ? typeColors[type]
                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-300'
              }`}
            >
              {type.charAt(0) + type.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Account + Date row */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="TransactionForm-1" className="label">
            Account
          </label>
          <select
            id="TransactionForm-1"
            disabled={!!initial}
            value={form.accountId}
            onChange={(e) =>
              setForm((f) => ({ ...f, accountId: e.target.value }))
            }
            className="input"
            required
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="TransactionForm-2" className="label">
            Date
          </label>
          <input
            id="TransactionForm-2"
            type="date"
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            className="input"
            required
          />
        </div>
      </div>

      {/* Description */}
      <div>
        <label htmlFor="TransactionForm-3" className="label">
          Description
        </label>
        <input
          id="TransactionForm-3"
          type="text"
          value={form.description}
          onChange={(e) =>
            setForm((f) => ({ ...f, description: e.target.value }))
          }
          placeholder="e.g. Grocery shopping at REWE"
          className="input"
          required
        />
      </div>

      {/* Amount */}
      <div>
        <label htmlFor="control-101" className="label">
          Amount{' '}
          {selectedAccount && (
            <span className="text-slate-400 font-normal">
              ({selectedAccount.currency})
            </span>
          )}
        </label>
        <input
          id="control-101"
          type="number"
          value={form.amount}
          onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
          placeholder="0.00"
          step="0.01"
          min="0"
          className="input"
          required
        />
      </div>

      {/* Transfer destination */}
      {form.type === 'TRANSFER' && (
        <div>
          <label htmlFor="TransactionForm-4" className="label">
            Transfer to account
          </label>
          <select
            id="TransactionForm-4"
            disabled={!!initial}
            required
            value={form.transferToId}
            onChange={(e) =>
              setForm((f) => ({ ...f, transferToId: e.target.value }))
            }
            className="input"
          >
            <option value="">— Select destination —</option>
            {accounts
              .filter((a) => a.id !== form.accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </div>
      )}

      {form.type === 'TRANSFER' &&
        selectedAccount?.currency !==
          accounts.find((a) => a.id === form.transferToId)?.currency && (
          <label className="label">
            Amount received
            <input
              className="input mt-1"
              type="number"
              step="0.01"
              min="0.01"
              value={form.receivedAmount}
              onChange={(e) =>
                setForm((f) => ({ ...f, receivedAmount: e.target.value }))
              }
              placeholder="Destination currency amount"
              required={!initial}
            />
          </label>
        )}
      {/* Category */}
      {form.type !== 'TRANSFER' && (
        <div>
          <label htmlFor="TransactionForm-5" className="label">
            Category
          </label>
          <select
            id="TransactionForm-5"
            value={form.categoryId}
            onChange={(e) =>
              setForm((f) => ({ ...f, categoryId: e.target.value }))
            }
            className="input"
          >
            <option value="">— Auto-detect —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Notes */}
      <div>
        <label htmlFor="control-102" className="label">
          Notes <span className="text-slate-400 font-normal">(optional)</span>
        </label>
        <input
          id="control-102"
          type="text"
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          placeholder="Any extra details..."
          className="input"
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 text-red-600 text-sm px-4 py-3 rounded-xl">
          {error}
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary flex-1"
        >
          Cancel
        </button>
        <button type="submit" disabled={loading} className="btn-primary flex-1">
          {loading ? 'Saving...' : initial ? 'Save changes' : 'Add Transaction'}
        </button>
      </div>
    </form>
  )
}
