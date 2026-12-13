import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { hall: 'index.html', sounding: 'sounding/index.html' },
    },
  },
})
