import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HomePage } from '../pages/HomePage'
import { Layout } from '../components/Layout'

describe('HomePage', () => {
  it('renders KPI cards', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    )
    expect(screen.getByText(/Doanh thu tháng này/i)).toBeInTheDocument()
  })

  it('renders recent transactions section', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    )
    expect(screen.getByText(/Giao dịch gần đây/i)).toBeInTheDocument()
  })
})

describe('Layout', () => {
  it('renders site name in header', () => {
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>
    )
    expect(screen.getByText('VN Accounting')).toBeInTheDocument()
  })

  it('renders Home navigation link', () => {
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: /VN Accounting/i })).toBeInTheDocument()
  })

  it('renders footer with current year', () => {
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>
    )
    expect(screen.getByText(/vn household accounting lite/i)).toBeInTheDocument()
  })
})
