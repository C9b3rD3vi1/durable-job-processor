import { configure } from '@testing-library/dom'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Give asynchronous UI assertions enough room under CI load without changing
// individual tests' state-based waiting strategy.
configure({ asyncUtilTimeout: 3000 })

afterEach(() => {
  cleanup()
})
