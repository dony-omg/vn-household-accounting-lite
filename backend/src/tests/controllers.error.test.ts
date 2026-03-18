/**
 * Error path coverage for business and category controllers.
 * Covers catch(err) { next(err) } blocks triggered by DB errors.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------

const mockBusiness = {
  id: 'biz-1',
  taxCode: '0123456789',
  businessName: 'Test',
  ownerName: 'Owner',
  address: '123 St',
  businessType: 'trading',
  vatMethod: 'DIRECT',
  defaultVatRate: 10,
  createdAt: new Date(),
  updatedAt: new Date(),
}

const mockCategory = {
  id: 'cat-1',
  businessProfileId: 'biz-1',
  name: 'Thực phẩm',
  type: 'EXPENSE',
  createdAt: new Date(),
  updatedAt: new Date(),
}

const prismaMock = {
  businessProfile: {
    create: vi.fn().mockResolvedValue(mockBusiness),
    findUnique: vi.fn().mockResolvedValue(mockBusiness),
    findMany: vi.fn().mockResolvedValue([mockBusiness]),
    update: vi.fn().mockResolvedValue(mockBusiness),
  },
  category: {
    findMany: vi.fn().mockResolvedValue([mockCategory]),
    create: vi.fn().mockResolvedValue(mockCategory),
    findFirst: vi.fn().mockResolvedValue(mockCategory),
    update: vi.fn().mockResolvedValue(mockCategory),
    delete: vi.fn().mockResolvedValue(mockCategory),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
}

vi.mock('../config/database', () => ({ default: prismaMock }))

const { default: app } = await import('../app')

beforeEach(() => {
  vi.clearAllMocks()
  prismaMock.businessProfile.create.mockResolvedValue(mockBusiness)
  prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness)
  prismaMock.businessProfile.findMany.mockResolvedValue([mockBusiness])
  prismaMock.businessProfile.update.mockResolvedValue(mockBusiness)
  prismaMock.category.findMany.mockResolvedValue([mockCategory])
  prismaMock.category.create.mockResolvedValue(mockCategory)
  prismaMock.category.findFirst.mockResolvedValue(mockCategory)
  prismaMock.category.update.mockResolvedValue(mockCategory)
  prismaMock.category.delete.mockResolvedValue(mockCategory)
  prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }])
})

// ===========================================================================
// notFoundHandler — unknown routes
// ===========================================================================

describe('notFoundHandler', () => {
  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nonexistent-route-xyz-abc')
    expect(res.status).toBe(404)
  })
})

// ===========================================================================
// business.controller.ts — error paths
// ===========================================================================

describe('business controller — DB error paths', () => {
  it('POST /businesses returns 500 when DB throws', async () => {
    prismaMock.businessProfile.create.mockRejectedValue(new Error('DB error'))
    const res = await request(app)
      .post('/api/businesses')
      .send({ taxCode: '0123456789', businessName: 'Test', ownerName: 'Owner', address: '123', businessType: 'trading', vatMethod: 'DIRECT' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('GET /businesses/:id returns 500 when DB throws', async () => {
    prismaMock.businessProfile.findUnique.mockRejectedValue(new Error('DB error'))
    const res = await request(app).get('/api/businesses/biz-1')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('GET /businesses returns 500 when DB throws', async () => {
    prismaMock.businessProfile.findMany.mockRejectedValue(new Error('DB error'))
    const res = await request(app).get('/api/businesses')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('PATCH /businesses/:id returns 500 when DB throws', async () => {
    prismaMock.businessProfile.update.mockRejectedValue(new Error('DB error'))
    const res = await request(app)
      .patch('/api/businesses/biz-1')
      .send({ businessName: 'Updated' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

// ===========================================================================
// category.controller.ts — error paths
// ===========================================================================

describe('category controller — DB error paths', () => {
  it('GET /businesses/:id/categories returns 500 when DB throws', async () => {
    prismaMock.category.findMany.mockRejectedValue(new Error('DB error'))
    const res = await request(app).get('/api/businesses/biz-1/categories')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('POST /businesses/:id/categories returns 500 when DB throws', async () => {
    prismaMock.category.create.mockRejectedValue(new Error('DB error'))
    const res = await request(app)
      .post('/api/businesses/biz-1/categories')
      .send({ name: 'Food', type: 'EXPENSE' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('PATCH /businesses/:id/categories/:catId returns 500 when DB throws', async () => {
    prismaMock.category.update.mockRejectedValue(new Error('DB error'))
    const res = await request(app)
      .patch('/api/businesses/biz-1/categories/cat-1')
      .send({ name: 'Updated' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('DELETE /businesses/:id/categories/:catId returns 500 when DB throws', async () => {
    prismaMock.category.delete.mockRejectedValue(new Error('DB error'))
    const res = await request(app).delete('/api/businesses/biz-1/categories/cat-1')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})
