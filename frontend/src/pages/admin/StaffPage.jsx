import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Pencil, UserPlus } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useAuth } from '../../context/auth'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn, Modal, Panel, Table } from '../../components/admin/ui'
import { Avatar } from '../../components/layout/UserMenu'
import { Field, FormAlert, PasswordInput } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import { EMAIL_RULES, PASSWORD_RULES, PHONE_PATTERN, applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'

const NAME_RULES = (label) => ({ required: `Enter the ${label}`, maxLength: { value: 100, message: 'Use 100 characters or fewer' } })

function StaffForm({ member, isSelf, onClose, onSaved }) {
  const editing = Boolean(member)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { firstName: member?.firstName ?? '', lastName: member?.lastName ?? '', email: member?.email ?? '', phone: member?.phone ?? '', role: member?.role ?? 'STAFF', status: member?.status ?? 'ACTIVE', password: '' },
  })
  const e = formState.errors
  const onSubmit = async (v) => {
    const body = {
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      phone: v.phone.trim() || undefined,
      ...(!isSelf && { role: v.role }),
      ...(editing && !isSelf && { status: v.status }),
      ...(!editing && { email: v.email.trim() }),
      ...(v.password && { password: v.password }),
    }
    try {
      if (editing) await api.patch(`/admin/staff/${member.id}`, body)
      else await api.post('/admin/staff', body)
      onSaved(editing ? 'Account saved' : 'Account created. Share the password with them privately; they can change it under Profile & security.')
    } catch (err) {
      applyServerErrors(err, setError, ['firstName', 'lastName', 'email', 'phone', 'role', 'status', 'password'])
    }
  }
  return (
    <Modal
      title={editing ? `Edit ${member.fullName}` : 'New staff account'}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="staff-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : editing ? 'Save' : 'Create account'}
          </Btn>
        </>
      }
    >
      <form id="staff-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormAlert>{e.root?.message}</FormAlert>
        </div>
        <Field label="First name" htmlFor="st-first" error={e.firstName?.message}>
          <input id="st-first" autoComplete="off" className={inputCls(e.firstName)} {...register('firstName', NAME_RULES('first name'))} />
        </Field>
        <Field label="Last name" htmlFor="st-last" error={e.lastName?.message}>
          <input id="st-last" autoComplete="off" className={inputCls(e.lastName)} {...register('lastName', NAME_RULES('last name'))} />
        </Field>
        <Field label="Email (used to log in)" htmlFor="st-email" error={e.email?.message} hint={editing ? 'The email cannot be changed here.' : undefined}>
          <input id="st-email" type="email" autoComplete="off" disabled={editing} className={inputCls(e.email)} {...register('email', editing ? {} : EMAIL_RULES)} />
        </Field>
        <Field label="Phone" htmlFor="st-phone" optional error={e.phone?.message}>
          <input id="st-phone" type="tel" className={inputCls(e.phone)} {...register('phone', { pattern: PHONE_PATTERN })} />
        </Field>
        <Field label="Role" htmlFor="st-role" hint={isSelf ? 'You cannot change your own role.' : 'Admins can also manage staff, settings and reports, and void payments.'}>
          <Select id="st-role" disabled={isSelf} className={inputCls(false)} {...register('role')}>
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </Field>
        {editing && (
          <Field label="Account" htmlFor="st-status" hint={isSelf ? 'You cannot deactivate your own account.' : 'Inactive accounts are logged out and cannot log in.'}>
            <Select id="st-status" disabled={isSelf} className={inputCls(false)} {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label={editing ? 'Set a new password' : 'Password'} htmlFor="st-pass" optional={editing} error={e.password?.message} hint={editing ? 'Leave empty to keep the current password. Setting one logs them out everywhere.' : 'At least 10 characters with a letter and a number.'}>
            <PasswordInput id="st-pass" autoComplete="new-password" invalid={Boolean(e.password)} {...register('password', editing ? { validate: (v) => !v || (v.length >= 10 && v.length <= 72 && /[A-Za-z]/.test(v) && /\d/.test(v)) || 'Use 10–72 characters with a letter and a number' } : PASSWORD_RULES)} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

export default function StaffPage() {
  usePageTitle('Staff accounts')
  const { user } = useAuth()
  const { notify } = useToast()
  const { data, loading, error, reload } = useApi('/admin/staff')
  const [modal, setModal] = useState(null)
  return (
    <>
      <AdminHeader
        title="Staff accounts"
        subtitle="People who can log in to this dashboard. Travelers never need an account."
        actions={
          <Btn onClick={() => setModal({})}>
            <UserPlus size={16} aria-hidden /> New account
          </Btn>
        }
      />
      <Panel padded={false}>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table caption="Staff accounts" head={['Name', 'Email', 'Role', 'Account', 'Last login', { label: <span className="sr-only">Actions</span> }]}>
            {data?.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-3">
                    <Avatar user={m} />
                    <span className="font-semibold text-brand-700">
                      {m.fullName} {m.id === user?.id && <span className="text-xs font-normal text-slate-500">(you)</span>}
                    </span>
                  </span>
                </td>
                <td className="rt-wide rt-bare px-4 py-3 text-slate-700">{m.email}</td>
                <td className="rt-third px-4 py-3">
                  <Badge tone={m.role === 'ADMIN' ? 'brand' : 'slate'}>{m.role === 'ADMIN' ? 'Admin' : 'Staff'}</Badge>
                </td>
                <td className="rt-corner px-4 py-3">
                  <Badge tone={m.status === 'ACTIVE' ? 'green' : 'amber'}>{m.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge>
                </td>
                <td className="rt-two px-4 py-3 text-slate-600">{m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }) : 'Never'}</td>
                <td className="rt-corner px-4 py-3 text-right">
                  <Btn variant="ghost" size="sm" onClick={() => setModal({ member: m })} data-row-action aria-label={`Edit ${m.fullName}`}>
                    <Pencil size={14} aria-hidden />
                  </Btn>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {modal && (
        <StaffForm
          member={modal.member}
          isSelf={modal.member?.id === user?.id}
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
