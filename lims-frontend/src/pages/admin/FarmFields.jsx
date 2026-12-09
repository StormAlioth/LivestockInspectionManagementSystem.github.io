import Field from '../../components/Field'

export const EMPTY_FARM = { farm_name: '', address: '', owner_name: '', owner_contact_number: '', owner_id_number: '' }

/**
 * The five farm details an admin must enter. `prefix` is 'farm.' when the fields sit inside the
 * "new user" form, because the server names those errors 'farm.farm_name' and so on.
 */
export default function FarmFields({ values, onChange, errors, prefix = '' }) {
  const bind = (name) => ({
    value: values[name],
    onChange: (e) => onChange(name, e.target.value),
    error: errors[prefix + name],
    required: true,
  })

  return (
    <>
      <Field label="Farm name" {...bind('farm_name')} />
      <Field label="Farm address" as="textarea" rows={3} {...bind('address')} />
      <Field label="Owner name" {...bind('owner_name')} />
      <Field label="Owner contact number" type="tel" {...bind('owner_contact_number')} />
      <Field label="Owner ID number (IC / passport)" {...bind('owner_id_number')} />
    </>
  )
}
