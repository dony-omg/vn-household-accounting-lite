import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HomePage } from '../pages/HomePage'
import { Layout } from '../components/Layout'

describe('HomePage', () => {
  it('renders welcome heading', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    )
    expect(screen.getByRole('heading', { name: /welcome to vn household accounting lite/i })).toBeInTheDocument()
  })

  it('renders description text', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    )
    expect(screen.getByText(/circular 88\/2021\/tt-btc/i)).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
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
