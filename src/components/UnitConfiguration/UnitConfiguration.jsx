import { useEffect, useState } from 'react'
import { createUnitConfiguration, getUnitConfigurations, updateUnitConfiguration } from '../../api/client.js'
import { useUnitConfiguration } from '../../context/UnitConfigurationContext.jsx'
import './UnitConfiguration.css'

function normalizeConfigurations(result) {
  const records = Array.isArray(result)
    ? result
    : result?.configurations ?? result?.data?.configurations ?? result?.data

  if (!Array.isArray(records)) return null

  return records
    .filter((record) => typeof (record.unit_name ?? record.name) === 'string')
    .map((record, index) => ({
      id: String(record.id ?? record.configuration_id ?? record.unit ?? index),
      unit_name: record.unit_name ?? record.name,
      unit: record.unit ?? '',
      active: record.active !== false,
      last_updated_by: record.last_updated_by,
    }))
}

function UnitConfiguration({ user, token }) {
  const { setConfiguration } = useUnitConfiguration()
  const [unitName, setUnitName] = useState('')
  const [unit, setUnit] = useState('')
  const [active, setActive] = useState(true)
  const [editingId, setEditingId] = useState(null)
  const [configurations, setConfigurations] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const isAdmin = user?.role?.trim().toLowerCase() === 'admin'

  useEffect(() => {
    if (!isAdmin) return undefined

    let isCurrent = true

    async function loadConfigurations() {
      try {
        const response = await getUnitConfigurations(token)
        const result = await response.json().catch(() => null)

        if (!response.ok) {
          throw new Error(result?.message ?? result?.error ?? 'Unable to load unit configurations.')
        }

        const records = normalizeConfigurations(result)
        if (!records) throw new Error('The configuration service returned an unexpected response.')
        if (!isCurrent) return

        setConfigurations(records)
        setConfiguration({
          units: records
            .filter((record) => record.active)
            .map((record) => ({ id: record.id, name: record.unit_name })),
        })
      } catch (error) {
        if (isCurrent) setErrorMessage(error.message || 'Unable to load unit configurations.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    loadConfigurations()
    return () => { isCurrent = false }
  }, [isAdmin, setConfiguration, token])

  if (!isAdmin) {
    return <div className="unit-config-access-denied">Administrator access is required to configure units.</div>
  }

  function resetForm() {
    setUnitName('')
    setUnit('')
    setActive(true)
    setEditingId(null)
  }

  function editConfiguration(record) {
    setUnitName(record.unit_name)
    setUnit(record.unit)
    setActive(record.active)
    setEditingId(record.id)
    setErrorMessage('')
    setSuccessMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    const normalizedName = unitName.trim()
    const normalizedUnit = unit.trim()
    const payload = {
      unit_name: normalizedName,
      unit: normalizedUnit,
      active,
      last_updated_by: user.id ?? user.user_id ?? 1,
    }

    try {
      const response = editingId
        ? await updateUnitConfiguration(editingId, payload, token)
        : await createUnitConfiguration(payload, token)
      const result = await response.json().catch(() => null)

      if (!response.ok) {
        setErrorMessage(result?.message ?? result?.error ?? 'Unable to save this unit.')
        return
      }

      const savedRecord = result?.configuration ?? result?.data ?? result ?? {}
      const savedName = savedRecord.unit_name ?? normalizedName
      const savedUnit = savedRecord.unit ?? normalizedUnit
      const savedActive = savedRecord.active ?? active
      const savedId = String(savedRecord.id ?? savedRecord.configuration_id ?? editingId ?? Date.now())
      const nextConfigurations = [
        ...configurations.filter((record) => record.id !== savedId && record.unit !== savedUnit),
        { id: savedId, unit_name: savedName, unit: savedUnit, active: savedActive },
      ]

      setConfigurations(nextConfigurations)
      setConfiguration({
        units: nextConfigurations
          .filter((record) => record.active)
          .map((record) => ({ id: record.id, name: record.unit_name })),
      })
      resetForm()
      setSuccessMessage(`${savedName} was ${editingId ? 'updated' : 'saved'}.`)
    } catch {
      setErrorMessage('Unable to connect to the configuration service. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="unit-config-page">
      <div className="unit-config-header">
        <div>
          <span className="unit-config-eyebrow">ADMIN SETTINGS</span>
          <h1>Configuration</h1>
          <p>Manage the units available to inventory and sales.</p>
        </div>
      </div>

      <section className="unit-config-card">
        <div className="unit-card-heading">
          <span className="unit-card-step">01</span>
          <div>
            <p>Set a display name and the unit code used by the system.</p>
          </div>
        </div>

        <form className="unit-entry-form" onSubmit={handleSubmit}>
          <label className="unit-field">
            <span>Unit name</span>
            <input
              value={unitName}
              onChange={(event) => setUnitName(event.target.value)}
              placeholder="e.g. Kilogram (kg)"
              maxLength={80}
              required
            />
          </label>
          <label className="unit-field">
            <span>Unit code</span>
            <input
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              placeholder="e.g. kg"
              maxLength={16}
              required
            />
          </label>
          <label className="unit-active-field">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            <span>Active</span>
          </label>
          <div className="unit-form-actions">
            <button className="unit-save-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Add unit'}
            </button>
            {editingId && <button className="unit-cancel-button" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>

        {errorMessage && <p className="unit-config-message error" role="alert">{errorMessage}</p>}
        {successMessage && <p className="unit-config-message success" role="status">{successMessage}</p>}

        <div className="configured-units-list">
          <div className="configured-units-title">
            <strong>Configured units</strong>
            <span>{configurations.length} {configurations.length === 1 ? 'unit' : 'units'}</span>
          </div>
          {isLoading ? (
            <div className="units-empty-state">Loading unit configurations…</div>
          ) : configurations.length === 0 ? (
            <div className="units-empty-state">No units added yet.</div>
          ) : (
            <ul className="units-list">
              {configurations.map((record) => (
                <li key={record.id}>
                  <span className="unit-name-mark" aria-hidden="true">U</span>
                  <span className="unit-record-details"><strong>{record.unit_name}</strong><small>{record.unit}</small></span>
                  <span className={`unit-status-pill${record.active ? ' active' : ''}`}>{record.active ? 'Active' : 'Inactive'}</span>
                  <div className="unit-row-actions">
                    <button type="button" onClick={() => editConfiguration(record)}>Edit</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}

export default UnitConfiguration
