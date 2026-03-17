import { test, expect } from '@playwright/test'

test.describe('Home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('displays the site title in the header', async ({ page }) => {
    await expect(page.getByText('VN Accounting')).toBeVisible()
  })

  test('displays welcome heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /welcome to vn household accounting lite/i })).toBeVisible()
  })

  test('has VN Accounting navigation link', async ({ page }) => {
    await expect(page.getByRole('link', { name: /VN Accounting/i })).toBeVisible()
  })

  test('displays footer with copyright', async ({ page }) => {
    await expect(page.getByText(/vn household accounting lite/i)).toBeVisible()
  })

  test('navigates back to home when clicking VN Accounting logo', async ({ page }) => {
    await page.getByText('VN Accounting').click()
    await expect(page).toHaveURL('/')
  })
})
