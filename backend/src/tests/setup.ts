// Set required environment variables before any module loads
process.env['DATABASE_URL'] = 'postgresql://test:test@localhost:5432/test_db'
process.env['NODE_ENV'] = 'test'
process.env['PORT'] = '0'
