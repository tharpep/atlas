# Service starter

A Copier template for a FastAPI service on Postgres, deployed to the homelab by a self-hosted
runner. It holds the parts every new service re-copied by hand: the app factory and lifespan,
settings, the asyncpg pool, migrations, API-key auth, the pooled HTTP client, `/health`, logging,
Sentry, CORS, CI and the deploy workflow with its rollback.

```sh
pip install "copier>=9,<10"
copier copy gh:tharpep/atlas ./my-service
```

Always copy from `gh:tharpep/atlas`, never from a local checkout. `.copier-answers.yml` records
the template's source as `_src_path`, and a local path would be published with the project.

The first question picks the starter; choose `service`. Pass `--defaults` to take every default,
or `-d name=value` to set an answer (`-d starter=service` skips the first question).

To take later template changes, commit the project and run `copier update` inside it. Copier
reads `.copier-answers.yml`, so keep that file.

Copier reads `copier.yml` only at the template root, for copy and update alike, so the questions
live in the repository root's `copier.yml`. Its `_subdirectory` points at
`starters/<starter>/template`, so nothing else in Atlas is copied.

## Questions

| Answer | Default | Used for |
|---|---|---|
| `project_name` | `example-service` | Package name, title and the defaults below. |
| `package_description` | `An example FastAPI service on the homelab.` | `pyproject.toml`, the OpenAPI description and the README. |
| `port` | `8000` | The deploy health check and the README's run command. |
| `migration_table` | `<project_name>_schema_migrations` | The table that records applied migrations. |
| `migration_lock_key` | A number derived from `project_name` | The Postgres advisory lock the migration runner takes. |
| `runner_label` | `<project_name>` | The self-hosted runner label in the deploy workflow. |
| `unit_name` | `<project_name>` | The systemd unit the deploy restarts. |
| `health_path` | `/health` | The route the app serves and the deploy health check calls. |
| `test_database_fixture` | no | A pytest fixture on a real Postgres, and a Postgres service in CI. |
| `rate_limiting` | no | slowapi, wired into the app. Nothing is limited until a route is decorated, and behind a reverse proxy it sees the proxy's address. |
| `cursor_pagination` | no | Keyset pagination helpers, used by the example route. |
| `service_client` | no | `call_upstream()`, an HTTP client that retries while the upstream restarts. |

Sources are `.jinja` files in `template/`, with the tests in `template/tests/`. Variables use
`[[ name ]]` and blocks use `{% if %}`, so GitHub's `${{ }}` passes through untouched.
