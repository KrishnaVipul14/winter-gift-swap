import { defineConfig } from 'vite';

export default defineConfig({
  // Shared backend validators must resolve to the frontend's installed dependency.
  resolve: { dedupe: ['zod'] },
});
