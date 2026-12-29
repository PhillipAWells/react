# react

<!-- >>> baseline -->
## Shared rules

- Do not commit on `main` or `dev`, except the first commit of a new repository. Work in a worktree on a `feature/` or `fix/` branch off `dev`, or a `hotfix/` branch off `main`.
- Use merge commits only. Merge hotfixes into both `main` and `dev`. Remove merged branches and worktrees.
- Merge into `main` only a commit that passed CI. Contributors who are not code owners use pull requests.
- Use Conventional Commits. Add no AI attribution or contributor credits.
- Run `sh scripts/check.sh` and pass it before pushing.
- Never use `--no-verify`, force-push or `git add -A`.
- Create release or dev release tags only when asked.
- Do not hand-edit `CHANGELOG.md`, files listed in `baseline.lock` or text between baseline markers.
- Update `README.md`, `SPEC.md` and `AGENTS.md` in the same change as the code they describe.
- Keep `AGENTS.md` to direct instructions. Point to documents by path.
- Never commit secrets.
- Read `CHANGELOG.md` and `git log` when you need history.
- Read `SPEC.md`, if present, before changing public behaviour.
- Read `docs/CONVENTIONS.md` before releasing, publishing, adding a dependency, or changing licensing, badges or repository settings.

### Node

- Use TypeScript in strict mode, with ESM.
- Use Yarn Berry only.
- Support all Node LTS versions that are not end-of-life.
- Publish only through CI.
<!-- <<< baseline -->

## Project

Shared React components, authentication and module federation utilities: three independent packages in `packages/`.

- Check: `sh scripts/check.sh`
- Root scripts: `yarn build`, `yarn lint`, `yarn test`, `yarn format`, `yarn format:check`
- Browser check of the verified loader: `sh scripts/check.project.sh`
- Registry contract: `schema/federation-registry.graphql`. Keep the client documents valid against it.
- URL policy and integrity cases: `testdata/vectors/`. Change the vectors with the rule; other implementations depend on them.
- `loadVerifiedModule` is the only way remote code runs. Add no other loader and no fallback.
- This repository is public: put no private names, hosts, addresses or local paths in tracked files.

## Read on demand

- `README.md`: before changing installation or usage.
- `packages/<name>/SPEC.md`: before changing a package's behaviour.
