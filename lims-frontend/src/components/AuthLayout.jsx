// Two-panel layout from the UI sketch (5.1 and 5.2): benefits on the left, the form on the right.
const BENEFITS = [
  { icon: '🔍', title: 'Easier Access', text: 'Find any animal and its records in seconds.' },
  { icon: '🩺', title: 'Healthier Animals', text: 'Track inspections, vaccinations and disease cases.' },
  { icon: '👥', title: 'Stronger Communities', text: 'Farmers and administrators working together.' },
]

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <aside className="auth-benefits">
        <div className="brand"><span className="brand-mark">L</span> LIMS</div>
        <p className="brand-tag">Livestock Inspection &amp; Health Management System</p>
        <ul>
          {BENEFITS.map((b) => (
            <li key={b.title}>
              <span className="benefit-icon" aria-hidden="true">{b.icon}</span>
              <div><strong>{b.title}</strong><span>{b.text}</span></div>
            </li>
          ))}
        </ul>
      </aside>
      <main className="auth-card">
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
      </main>
    </div>
  )
}
