<div align="center">
  <img src="https://styleframe.dev/logotype-light.svg" alt="Styleframe" width="320" height="120">

**Type-safe, Composable CSS in TypeScript**

Write everything from simple UI styles to full design systems with Styleframe’s TypeScript CSS API, and it’s AI-ready by design.

[![npm version](https://img.shields.io/npm/v/styleframe.svg)](https://www.npmjs.com/package/styleframe)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Discord](https://img.shields.io/discord/1395724958919032943?label=Discord&logo=discord)](https://discord.gg/KCVwuGz44M)

[Homepage](https://styleframe.dev) · [Documentation](https://styleframe.dev/docs)

</div>

---

# styleframe

## Features

- **Type-safe CSS API**: Your editor checks every API call as you type, and `styleframe check` reports references to tokens that don't exist.
- **Composable & Modular**: You build design systems from reusable, composable functions.
- **Built-in Theming**: You create light and dark modes and custom themes.
- **Framework Agnostic**: It works with React, Vue, Svelte, Solid, Astro and more.
- **First-class DX**: You get IDE autocomplete, in-editor docs and static analysis.

## Quick Start

### Installation

```bash
# npm
npx styleframe init && npm install

# pnpm
pnpx styleframe init && pnpm install

# yarn
yarn dlx styleframe init && yarn install

# bun
bunx styleframe init && bun install
```

The command above does four things:

- It adds the `styleframe` packages to your `package.json`: seven as development dependencies, and `@styleframe/runtime` as a dependency.
- It adds the `styleframe` plugin to `vite.config.ts` or `nuxt.config.ts`, if your project has one.
- It creates a new `styleframe.config.ts` file, unless you already have one.
- It creates or updates `tsconfig.json` with the Styleframe includes.

## Usage

```typescript
import { styleframe } from "styleframe";

const s = styleframe();
const { variable, ref, selector, theme } = s;

// Define design tokens
const colorPrimary = variable("color--primary", "#006cff");
const spacing = variable("spacing--md", "1rem");

// Create styles
selector(".button", {
    backgroundColor: ref(colorPrimary),
    padding: ref(spacing),
    borderRadius: "4px",
    color: "white",

    "&:hover": {
        opacity: 0.9,
    },
});

// Add dark theme
theme("dark", (ctx) => {
    ctx.variable(colorPrimary, "#60a5fa");
});

export default s;
```

## Why styleframe?

We've worked on design systems for successful companies for over 10 years, and we've learned a lot along the way about what makes a great design system. Styleframe is built on what we learned, to help you build your own.

[Read more](https://styleframe.dev/docs) about Styleframe's philosophy and design principles.

## Framework Integration

Styleframe works with any framework:

- **Vite**: Styleframe has native plugin support.
- **React**: It's a good fit for component libraries.
- **Vue**: It's fully compatible with single-file components (SFCs).
- **Svelte**: It works with no extra setup.
- **Astro**: It's ready for static sites.
- **Solid**: It gives you reactive styling.

See the [installation guide](https://styleframe.dev/docs/getting-started/installation/vite) for framework-specific setup.

## Documentation

The full documentation is at [https://styleframe.dev](https://styleframe.dev), and these pages are a good place to start:

- **[Getting Started](https://styleframe.dev/docs/getting-started/introduction)**: learn the basics
- **[API Reference](https://styleframe.dev/docs/api/variables)**: the complete API documentation
- **[Guides](https://styleframe.dev/docs/getting-started/guides)**: step-by-step tutorials

## Community

- **[Discord](https://discord.gg/KCVwuGz44M)**: chat with the community
- **[GitHub Issues](https://github.com/uxfront-com/styleframe/issues)**: report bugs or request features

## Development

```bash
# Clone the repository
git clone https://github.com/uxfront-com/styleframe.git

# Install dependencies
pnpm install

# Build
pnpm build

# Run tests
pnpm test
```

## License

Styleframe is [MIT licensed](./LICENSE).

## Styleframe Pro

[Styleframe Pro](https://styleframe.dev/pricing) adds advanced features:

- Premium composables and design tokens
- Advanced theming capabilities
- Priority support
- Commercial licenses

---

<div align="center">
  <sub>Built with ❤️ by <a href="https://github.com/styleframe-dev">styleframe</a></sub>
</div>
