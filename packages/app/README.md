> Revisão do repositório: **2026-05-13** (sincronização de versões do monorepo).

# React + TypeScript + Vite

## Internacionalização / Internationalisation

Português de Portugal é o idioma inicial. Escolhe **Português (Portugal)** ou **English** no ecrã de entrada ou em **Configurações → Geral → Idioma da interface**. No Electron, a preferência local aplica-se à aplicação, ao menu da tray e às notificações suportadas. Não é enviada à conta nem ao serviço de proteção.

Esta etapa abrange os textos principais de entrada, registo e onboarding, os 12 ecrãs principais, as configurações de aparência, os avisos de cobertura, as notificações desktop e a interface de atualização. O MATRIX inclui explicações offline traduzidas; os diagnósticos contextuais e as respostas de fornecedores podem ter um idioma diferente.

Ao acrescentar mensagens, usa `src/lib/appMessages.ts` para a cópia partilhada e `useAppLanguage()` para a cópia específica de um componente. Traduz os estados do serviço a partir de códigos e parâmetros estáveis. Preserva as diferenças entre «indisponível», «inconclusivo» e «deteção», e disponibiliza os registos originais para diagnóstico. Mantém permissões, rotas e veredictos independentes do idioma.

Antes de apresentar suporte bilingue completo, revê os detalhes técnicos sem códigos de origem, as lições do Simulador, as exportações, o instalador e os utilitários de serviço. Confirma os diálogos nativos em execução no Windows e nas edições Linux distribuídas.

**English.** Portuguese is the default. Change the language on the sign-in screen or under **Settings → General → Interface language**. The choice is stored locally and applies to the app, the Electron tray menu and supported desktop notifications. Core screens and common status messages are available in both languages. Original diagnostic records, some exercise and report content, and external provider replies may still be in another language.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
