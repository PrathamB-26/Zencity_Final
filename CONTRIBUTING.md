# Contributing to ZenCity

Thank you for your interest in contributing to ZenCity!

## Development Setup
1. Follow the setup instructions in README.md.
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Make your changes following the code style guidelines below.
4. Run the full test suite before submitting: `npm test` (root).
5. Submit a pull request with a clear description of your changes.

## Code Style
- Backend (Node.js): ESLint + Prettier. Run `npm run lint:fix` in `backend/`.
- Frontend (React): ESLint + Prettier. Run `npm run lint:fix` in `frontend/`.
- Python: Follow PEP 8. Use 4-space indentation.
- SQL: UPPERCASE keywords, snake_case identifiers, aligned columns.

## Commit Messages
Use conventional commits format:
- `feat:` new feature
- `fix:` bug fix
- `docs:` documentation only
- `test:` adding or updating tests
- `refactor:` code change that neither fixes a bug nor adds a feature
- `chore:` build process or tooling changes

## Testing
- All new backend routes must have at least one test in `backend/tests/`.
- All new React components must have a Vitest unit test in `frontend/src/__tests__/`.
- Run `npm test` from the project root to run all test suites.

## Pull Request Checklist
- [ ] Tests pass (`npm test` from root)
- [ ] Lint passes (`npm run lint` in backend and frontend)
- [ ] README updated if new endpoints or features added
- [ ] No `.env` files, `node_modules/`, or `__pycache__/` committed
