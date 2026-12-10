import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Focused guard for the React surfaces: TypeScript already checks the rest of
// the tree, and these two rules catch hook mistakes the compiler cannot see.
// The React Compiler rules are not enabled yet: enabling them is its own
// migration once the codebase has no findings with the classic rules.
export default tseslint.config(
  {
    ignores: ['dist/**', 'dist-electron/**', 'release/**', 'build/**', 'node_modules/**', 'artifacts/**', 'scratch/**'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
);
