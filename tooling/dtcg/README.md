# @styleframe/dtcg

A parser, validator and serializer for the DTCG (Design Tokens Community Group) format, written for Styleframe and conformant to the spec. It implements these W3C Community Group reports:

- [Design Tokens Format Module 2025.10](https://www.designtokens.org/format/)
- [Design Tokens Color Module 2025.10](https://www.designtokens.org/color/)
- [Design Tokens Resolver Module 2025.10](https://www.designtokens.org/resolver/)

## Install

```sh
pnpm add @styleframe/dtcg
```

## Usage

```ts
import { readFile } from "node:fs/promises";
import { parse, resolveAliases, applyInheritance, validate } from "@styleframe/dtcg";

const jsonString = await readFile("tokens.json", "utf8");
const doc = parse(jsonString);
const errors = validate(doc);
const inherited = applyInheritance(doc);
const resolved = resolveAliases(inherited);
```

[AGENTS.md](./AGENTS.md) has the full API reference.

## Features

- It parses and validates `.tokens.json` documents.
- It parses and resolves `.resolver.json` documents, with their sets, modifiers and resolution order.
- It supports all seven primitive token types: `color`, `dimension`, `fontFamily`, `fontWeight`, `duration`, `cubicBezier` and `number`.
- It supports all six composite token types: `border`, `strokeStyle`, `transition`, `shadow`, `gradient` and `typography`.
- It supports all 14 color spaces from the Color Module: `srgb`, `srgb-linear`, `hsl`, `hwb`, `lab`, `lch`, `oklab`, `oklch`, `display-p3`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz-d50` and `xyz-d65`.
- It resolves aliases transitively, and it detects circular references.
- Tokens inherit `$type` and `$deprecated` through nested groups.
- It checks that vendor extension namespaces use reverse-DNS names.
- It's framework-agnostic, with no runtime, no DOM and no filesystem assumptions.
