import '@testing-library/jest-dom/vitest'

// jsdom has no object URLs (used for picture previews); give tests a harmless stand-in.
if (!URL.createObjectURL) {
  URL.createObjectURL = () => 'blob:test-preview'
  URL.revokeObjectURL = () => {}
}
