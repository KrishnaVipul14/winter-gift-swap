import { defineConfig } from 'vite';

export default defineConfig({
  // Shared validators and router imports use the frontend's installed dependencies.
  resolve: { dedupe: ['zod', 'react-router', 'react-router-dom'] },
});
