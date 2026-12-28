import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn, Modal, Panel, Table } from '../../components/admin/ui'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import { STATUS_TONE, titleCase } from '../../lib/adminStatus'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'
import { useConfirm } from '../../context/confirm'

function CategoryForm({ category, onClose, onSaved }) {
  const editing = Boolean(category)
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { name: category?.name ?? '', description: category?.description ?? '', status: category?.status ?? 'ACTIVE' } })
  const e = formState.errors
  const onSubmit = async (v) => {
    const body = { name: v.name.trim(), description: v.description.trim() || null, status: v.status }
    try {
      if (editing) await api.patch(`/admin/categories/${category.id}`, body)
      else await api.post('/admin/categories', body)
      onSaved(editing ? 'Category saved' : 'Category added')
    } catch (err) {
      applyServerErrors(err, setError, ['name', 'description', 'status'])
    }
  }
  return (
    <Modal
      title={editing ? `Edit ${category.name}` : 'New category'}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="category-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Save'}
          </Btn>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert>{e.root?.message}</FormAlert>
        <Field label="Name" htmlFor="c-name" error={e.name?.message}>
          <input id="c-name" className={inputCls(e.name)} {...register('name', { required: 'Enter a name', maxLength: { value: 100, message: 'Use 100 characters or fewer' } })} />
        </Field>
        <Field label="Description" htmlFor="c-desc" optional error={e.description?.message}>
          <textarea id="c-desc" rows={2} className={inputCls(e.description)} {...register('description', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
        </Field>
        <Field label="Status" htmlFor="c-status">
          <Select id="c-status" className={inputCls(false)} {...register('status')}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
        </Field>
      </form>
    </Modal>
  )
}

export default function CategoriesPage() {
  usePageTitle('Categories')
  const { notify } = useToast()
  const { data, loading, error, reload } = useApi('/admin/categories')
  const confirm = useConfirm()
  const [modal, setModal] = useState(null)
  const remove = async (c) => {
    if (!(await confirm({ title: `Delete the "${c.name}" category?`, message: 'It is removed from the website. Tours in it are not deleted.', confirmLabel: 'Delete category' }))) return
    try {
      await api.delete(`/admin/categories/${c.id}`)
      notify('Category deleted')
      reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }
  return (
    <>
      <AdminHeader
        title="Categories"
        subtitle="Groups used to filter tours on the website."
        actions={
          <Btn onClick={() => setModal({})}>
            <Plus size={16} aria-hidden /> New category
          </Btn>
        }
      />
      <Panel padded={false}>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table caption="Categories" head={['Name', 'Description', { label: 'Tours', className: 'text-right' }, 'Status', { label: <span className="sr-only">Actions</span> }]} empty={data?.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No categories yet.</p>}>
            {data?.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-brand-700">{c.name}</td>
                <td className="rt-wide rt-bare px-4 py-3 text-slate-600">{c.description}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  <Link to={`/admin/tours?categoryId=${c.id}`} className="text-sea-700 hover:underline">
                    {c.packageCount}
                  </Link>
                </td>
                <td className="rt-corner px-4 py-3">
                  <Badge tone={STATUS_TONE[c.status]}>{titleCase(c.status)}</Badge>
                </td>
                <td className="rt-actions whitespace-nowrap px-4 py-3 text-right">
                  <Btn variant="ghost" size="sm" onClick={() => setModal({ category: c })} data-row-action aria-label={`Edit ${c.name}`}>
                    <Pencil size={14} aria-hidden />
                  </Btn>
                  {c.packageCount === 0 && (
                    <Btn variant="ghost" size="sm" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}>
                      <Trash2 size={14} className="text-rose-700" aria-hidden />
                    </Btn>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {modal && (
        <CategoryForm
          category={modal.category}
          onClose={() => setModal(null)}
          onSaved={(m) => {
            setModal(null)
            notify(m)
            reload()
          }}
        />
      )}
    </>
  )
}
