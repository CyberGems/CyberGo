import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Focused guard for the React surfaces: TypeScript already checks the rest of
// the tree, and the React Compiler rules catch hook mistakes the compiler
// cannot see. The recommended set is enforced now that the tree has no
// findings, so a new one fails CI instead of piling up as debt.
export default tseslint.config(
  {
    ignores: ['dist/**', 'dist-electron/**', 'release/**', 'build/**', 'node_modules/**', 'artifacts/**', 'scratch/**'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
);
