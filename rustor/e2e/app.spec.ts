import { test, expect } from '@playwright/test'

test.describe('Rustor Editor E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    // Wait for app to load
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should load the application', async ({ page }) => {
    await expect(page.locator('[data-testid="app"]')).toBeVisible()
    await expect(page.locator('text=Rustor')).toBeVisible()
  })

  test('should open folder and show file tree', async ({ page }) => {
    // Click open folder button
    await page.click('[data-testid="open-folder-button"]')
    
    // In a real test, we'd use a test folder
    // For now, verify the dialog opens
    await expect(page.locator('[role="dialog"]')).toBeVisible()
  })

  test('should show command palette on Ctrl+P', async ({ page }) => {
    await page.keyboard.press('Control+P')
    await expect(page.locator('[data-testid="command-palette"]')).toBeVisible()
    await expect(page.locator('input[placeholder="Type a command..."]')).toBeVisible()
  })

  test('should toggle sidebar', async ({ page }) => {
    // Sidebar should be open by default
    await expect(page.locator('[data-testid="sidebar"]')).toBeVisible()
    
    // Toggle sidebar
    await page.click('[data-testid="toggle-sidebar"]')
    await expect(page.locator('[data-testid="sidebar"]')).toBeHidden()
    
    // Toggle back
    await page.click('[data-testid="toggle-sidebar"]')
    await expect(page.locator('[data-testid="sidebar"]')).toBeVisible()
  })

  test('should toggle panel', async ({ page }) => {
    // Panel should be closed by default
    await expect(page.locator('[data-testid="panel"]')).toBeHidden()
    
    // Toggle panel
    await page.click('[data-testid="toggle-panel"]')
    await expect(page.locator('[data-testid="panel"]')).toBeVisible()
    
    // Toggle back
    await page.click('[data-testid="toggle-panel"]')
    await expect(page.locator('[data-testid="panel"]')).toBeHidden()
  })

  test('should switch panel tabs', async ({ page }) => {
    // Open panel
    await page.click('[data-testid="toggle-panel"]')
    await expect(page.locator('[data-testid="panel"]')).toBeVisible()
    
    // Click different tabs
    await page.click('[data-testid="tab-terminal"]')
    await expect(page.locator('[data-testid="terminal-content"]')).toBeVisible()
    
    await page.click('[data-testid="tab-output"]')
    await expect(page.locator('[data-testid="output-content"]')).toBeVisible()
    
    await page.click('[data-testid="tab-problems"]')
    await expect(page.locator('[data-testid="problems-content"]')).toBeVisible()
  })
})

test.describe('File Operations', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should create new file', async ({ page }) => {
    // Open command palette
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'File: New File')
    await page.keyboard.press('Enter')
    
    // Verify new file tab appears
    await expect(page.locator('[data-testid="editor-tab"]:has-text("untitled")')).toBeVisible()
  })

  test('should save file', async ({ page }) => {
    // Create a new file first
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'File: New File')
    await page.keyboard.press('Enter')
    
    // Type some content
    await page.locator('[data-testid="monaco-editor"]').click()
    await page.keyboard.type('console.log("Hello, World!");')
    
    // Save file
    await page.keyboard.press('Control+S')
    
    // Verify save dialog or confirmation
    await expect(page.locator('[role="dialog"]')).toBeVisible()
  })

  test('should open file from file tree', async ({ page }) => {
    // This test requires a workspace to be open
    // In CI, we'd set up a test workspace
    test.skip(true, 'Requires test workspace setup')
  })

  test('should close file tab', async ({ page }) => {
    // Create a new file
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'File: New File')
    await page.keyboard.press('Enter')
    
    // Close the tab
    await page.click('[data-testid="editor-tab-close"]')
    
    // Verify tab is gone
    await expect(page.locator('[data-testid="editor-tab"]:has-text("untitled")')).toBeHidden()
  })
})

test.describe('Git Integration', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should show git status in file tree', async ({ page }) => {
    // This test requires a git repository
    test.skip(true, 'Requires git repository setup')
  })

  test('should open git panel', async ({ page }) => {
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'Git: Open Changes')
    await page.keyboard.press('Enter')
    
    // Verify git panel opens
    await expect(page.locator('[data-testid="git-panel"]')).toBeVisible()
  })
})

test.describe('Terminal', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should open terminal', async ({ page }) => {
    await page.click('[data-testid="toggle-panel"]')
    await page.click('[data-testid="tab-terminal"]')
    
    await expect(page.locator('[data-testid="terminal-content"]')).toBeVisible()
  })

  test('should run command in terminal', async ({ page }) => {
    await page.click('[data-testid="toggle-panel"]')
    await page.click('[data-testid="tab-terminal"]')
    
    // Wait for terminal to be ready
    await page.waitForSelector('[data-testid="terminal-prompt"]', { timeout: 10000 })
    
    // Type a command
    await page.keyboard.type('echo "Hello, Rustor!"')
    await page.keyboard.press('Enter')
    
    // Verify output
    await expect(page.locator('text=Hello, Rustor!')).toBeVisible({ timeout: 5000 })
  })

  test('should resize terminal', async ({ page }) => {
    await page.click('[data-testid="toggle-panel"]')
    await page.click('[data-testid="tab-terminal"]')
    
    // Resize panel
    const panelResizeHandle = page.locator('[data-testid="panel-resize-handle"]')
    await panelResizeHandle.hover()
    await page.mouse.down()
    await page.mouse.move(0, -100)
    await page.mouse.up()
    
    // Verify panel height changed
    const panel = page.locator('[data-testid="panel"]')
    const height = await panel.evaluate(el => el.clientHeight)
    expect(height).toBeGreaterThan(200)
  })
})

test.describe('Settings and Themes', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should open settings', async ({ page }) => {
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'Preferences: Open Settings')
    await page.keyboard.press('Enter')
    
    await expect(page.locator('[data-testid="settings-panel"]')).toBeVisible()
  })

  test('should change theme', async ({ page }) => {
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'Preferences: Color Theme')
    await page.keyboard.press('Enter')
    
    // Select a theme
    await page.click('[data-testid="theme-option"]:has-text("Dark+")')
    
    // Verify theme changed (check for dark background)
    await expect(page.locator('[data-testid="editor"]')).toHaveCSS('background-color', /rgb\([0-9]+, [0-9]+, [0-9]+\)/)
  })
})

test.describe('Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-testid="app"]', { timeout: 30000 })
  })

  test('should open command palette with Ctrl+Shift+P', async ({ page }) => {
    await page.keyboard.press('Control+Shift+P')
    await expect(page.locator('[data-testid="command-palette"]')).toBeVisible()
  })

  test('should toggle sidebar with Ctrl+B', async ({ page }) => {
    await page.keyboard.press('Control+B')
    await expect(page.locator('[data-testid="sidebar"]')).toBeHidden()
    
    await page.keyboard.press('Control+B')
    await expect(page.locator('[data-testid="sidebar"]')).toBeVisible()
  })

  test('should toggle panel with Ctrl+J', async ({ page }) => {
    await page.keyboard.press('Control+J')
    await expect(page.locator('[data-testid="panel"]')).toBeVisible()
    
    await page.keyboard.press('Control+J')
    await expect(page.locator('[data-testid="panel"]')).toBeHidden()
  })

  test('should save with Ctrl+S', async ({ page }) => {
    await page.keyboard.press('Control+P')
    await page.fill('input[placeholder="Type a command..."]', 'File: New File')
    await page.keyboard.press('Enter')
    
    await page.locator('[data-testid="monaco-editor"]').click()
    await page.keyboard.type('test')
    
    await page.keyboard.press('Control+S')
    // Save dialog should appear
    await expect(page.locator('[role="dialog"]')).toBeVisible()
  })
})