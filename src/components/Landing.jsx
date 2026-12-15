import { useState } from 'react'
import companyLogo from '../assets/KE_Enterprise.png'
import UnitConfiguration from './UnitConfiguration/UnitConfiguration.jsx'
import Items from './Items/Items.jsx'
import Suppliers from './Suppliers/Suppliers.jsx'
import Customers from './Customers/Customers.jsx'
import Sales from './Sales/Sales.jsx'
import Purchases from './Purchases/Purchases.jsx'
import CustomerTransactions from './CustomerTransactions/CustomerTransactions.jsx'
import Overview from './Overview/Overview.jsx'
import './Landing.css'

const navigation = [
  { label: 'Overview', icon: 'grid', section: 'overview' },
  { label: 'Items & stock', icon: 'box', section: 'inventory' },
  { label: 'Sales', icon: 'sales', section: 'sales' },
  { label: 'Customer transactions', icon: 'report', section: 'customer-transactions' },
  { label: 'Purchases', icon: 'cart', section: 'purchases' },
  { label: 'GST & reports', icon: 'report', section: 'gst' },
  { label: 'Customers', icon: 'users', section: 'customers' },
  { label: 'Suppliers', icon: 'truck', section: 'suppliers' },
  { label: 'Employees', icon: 'person', section: 'employees' },
  { label: 'Configuration', icon: 'settings', section: 'configuration' },
]

const iconPaths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  box: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.8 7.5 4.4 7.5-4.4M12 12v9" /></>,
  sales: <><path d="M4 19V5m0 14h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M16 6h4v4" /></>,
  cart: <><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 1.9-1.4L21 9H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
  report: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 13h8M8 17h8" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" /><circle cx="9.5" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  truck: <><path d="M3 6h11v12H3zM14 10h4l3 3v5h-7z" /><circle cx="7.5" cy="19" r="1.5" /><circle cx="17.5" cy="19" r="1.5" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.4.8l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.4-.8l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.7l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.4-.8l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.4.8l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  construction: <><path d="M3 20h18M5 20V9l7-5 7 5v11" /><path d="M9 20v-6h6v6M3 9h18" /></>,
}

function Icon({ name, size = 19 }) {
  return (
    <svg
      aria-hidden="true"
      className="dashboard-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconPaths[name]}
    </svg>
  )
}

function Landing({ companyName, user, token, onLogout }) {
  const [activeSection, setActiveSection] = useState('overview')
  const userRoles = [user?.role, ...(Array.isArray(user?.roles) ? user.roles : [])]
  const isAdmin = userRoles.some((role) => typeof role === 'string' && role.trim().toLowerCase() === 'admin')
  const visibleNavigation = navigation.filter((item) => item.section !== 'configuration' || isAdmin)
  const selectedNavigation = visibleNavigation.find((item) => item.section === activeSection)

  function handleNavigation(event, section) {
    event.preventDefault()
    setActiveSection(section)
  }

  return (
    <main className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <a className="dashboard-brand" href="#overview" onClick={(event) => handleNavigation(event, 'overview')}>
          <img src={companyLogo} alt={`${companyName} logo`} />
        </a>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="dashboard-nav" aria-label="Main navigation">
          {visibleNavigation.map((item) => (
            <a
              key={item.section}
              className={`nav-link${activeSection === item.section ? ' active' : ''}`}
              href={`#${item.section}`}
              onClick={(event) => handleNavigation(event, item.section)}
              aria-current={activeSection === item.section ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-logout" type="button" onClick={onLogout}>
            <Icon name="logout" />
            <span>Sign out</span>
          </button>
          <div className="sidebar-user">
            <div className="user-avatar">KE</div>
            <div className="sidebar-user-details">
              <strong>{user?.username || 'Workspace user'}</strong>
              <span>{companyName}</span>
            </div>
          </div>
        </div>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{selectedNavigation?.label}</strong>
          </div>
        </header>

        {activeSection === 'overview' ? (
          <Overview token={token} />
        ) : activeSection === 'configuration' && isAdmin ? (
          <UnitConfiguration user={user} token={token} />
        ) : activeSection === 'inventory' ? (
          <Items user={user} token={token} />
        ) : activeSection === 'suppliers' ? (
          <Suppliers user={user} token={token} />
        ) : activeSection === 'customer-transactions' ? (
          <CustomerTransactions user={user} token={token} />
        ) : activeSection === 'purchases' ? (
          <Purchases user={user} token={token} />
        ) : activeSection === 'customers' ? (
          <Customers user={user} token={token} />
        ) : activeSection === 'sales' ? (
          <Sales user={user} token={token} onNavigate={setActiveSection} />
        ) : (
          <section className="under-construction-page" aria-labelledby="construction-title">
            <div className="construction-card">
              <div className="construction-illustration"><Icon name="construction" size={32} /></div>
              <span className="construction-eyebrow">{selectedNavigation?.label}</span>
              <h1 id="construction-title">Under Construction</h1>
              <p>We’re working on this page. Please check back soon.</p>
              <div className="construction-progress" aria-hidden="true"><span /></div>
              <span className="construction-footer">{companyName} workspace</span>
            </div>
          </section>
        )}
      </section>
    </main>
  )
}

export default Landing
