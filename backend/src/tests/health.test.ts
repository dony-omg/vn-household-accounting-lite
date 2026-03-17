import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

// Mock Prisma before importing app to avoid real DB connections
vi.mock('../config/database', () => ({
  default: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $connect: vi.fn().mockResolvedValue(undefined),
    $disconnect: vi.fn().mockResolvedValue(undefined),
  },
}))

// Import app after mocks are set up
const { default: app } = await import('../app')

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 200 with status ok when database is healthy', async () => {
    const res = await request(app).get('/api/health')

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(res.body).toHaveProperty('timestamp')
    expect(res.body.services.database.status).toBe('ok')
  })

  it('returns 503 with degraded status when database is unhealthy', async () => {
    const prisma = await import('../config/database')
    vi.mocked(prisma.default.$queryRaw).mockRejectedValueOnce(new Error('DB down'))

    const res = await request(app).get('/api/health')

    expect(res.status).toBe(503)
    expect(res.body.status).toBe('degraded')
    expect(res.body.services.database.status).toBe('error')
  })
})
