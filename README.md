# react

Shared React components, authentication and module federation utilities.

[![CI](https://github.com/PhillipAWells/react/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/PhillipAWells/react/actions/workflows/ci.yml)
[![Release](https://github.com/PhillipAWells/react/actions/workflows/release.yml/badge.svg?event=push)](https://github.com/PhillipAWells/react/actions/workflows/release.yml)
[![GitHub release](https://img.shields.io/github/v/release/PhillipAWells/react)](https://github.com/PhillipAWells/react/releases)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![Sponsor](https://img.shields.io/badge/sponsor-PhillipAWells-ea4aaa)](https://github.com/sponsors/PhillipAWells)

There is no stable release of 4.0.0 yet, only dev builds.

| Package | Contents |
| --- | --- |
| [`@pawells/react-shared`](./packages/react-shared) | MUI-based components, notifications, inactivity warning, Voronoi background |
| [`@pawells/react-auth`](./packages/react-auth) | OpenID Connect sign-in with PKCE and an origin-checked `fetch` |
| [`@pawells/react-federation-core`](./packages/react-federation-core) | Remote React modules, verified before they run |

## Installation

Install the dev build. Without `@dev` you get an empty placeholder until the first release.

```sh
npm install @pawells/react-shared@dev
npm install @pawells/react-auth@dev
npm install @pawells/react-federation-core@dev
```

Each package lists its peer dependencies in its README. React 19 and Node 22 or later.

## Usage

The packages do not depend on each other. See each package's `README.md` for usage and `SPEC.md` for its behaviour.

## Development

```sh
sh scripts/check.sh
```

The check includes a test in a real browser and downloads Chromium on first use.

## License

[MIT](./LICENSE)
